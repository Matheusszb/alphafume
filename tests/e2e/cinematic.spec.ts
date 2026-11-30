import { test, expect, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const routes = [
  '/', '/agendamento/', '/orcamento/', '/servicos/', '/servicos/abertura-de-farois/',
  '/servicos/instalacao-de-parabrisa/', '/servicos/insulfilm/', '/servicos/ppf/',
  '/servicos/reparo-de-parabrisa/', '/servicos/restauracao-de-farois/',
  '/sobre/', '/galeria/', '/produtos/', '/produtos/catalogo-em-preparacao/',
  '/blog/', '/blog/como-escolher-pelicula-automotiva/',
  '/blog/quando-parabrisa-pode-ser-reparado/', '/perguntas-frequentes/',
  '/contato/', '/politica-de-privacidade/', '/termos-de-uso/', '/caminho-inexistente/'
];

// Compare the composited viewport. A moving particle hidden behind a panel
// changes its CSS transform but cannot change any pixels in these frames.
async function countChangedPixels(page: Page, first: Buffer, second: Buffer) {
  return page.evaluate(async ([before, after]) => {
    async function pixels(png: string) {
      const bytes = Uint8Array.from(atob(png), char => char.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      image.close();
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const [a, b] = await Promise.all([pixels(before), pixels(after)]);
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) >= 12) changed++;
    }
    return { changed, total: a.length / 4 };
  }, [first.toString('base64'), second.toString('base64')]);
}

test('every page renders the Alpha logo and moving cinematic scene', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  const measurements = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('alpha_intro_seen', 'yes'));
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('#main h1')).toBeVisible();
    const logo = page.locator('.site-header .brand img');
    await expect(logo).toBeVisible();
    await logo.evaluate(image => (image as HTMLImageElement).decode());
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const firstParticle = page.locator('.cinematic-particles i:visible').first();
    await expect(firstParticle).toHaveCSS('animation-play-state', 'running');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No overflow on ${route}`).toBe(true);
    const name = route === '/' ? 'home' : route.replaceAll('/', '_').replace(/^_|_$/g, '');
    // Keep the layout and its original paint order. Stop the hero, beams and
    // reflections so the particle layer alone must produce a visible change.
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        const element = (animation.effect as KeyframeEffect | null)?.target;
        if (!(element instanceof Element && element.closest('.cinematic-particles'))) animation.pause();
      }
    });
    const first = await page.screenshot({ path: testInfo.outputPath(`${name}.png`), scale: 'css' });
    await page.waitForTimeout(420);
    const second = await page.screenshot({ path: testInfo.outputPath('motion', `${name}.png`), scale: 'css' });
    const { changed, total } = await countChangedPixels(page, first, second);
    expect(changed / total, `Particle motion visible in two rendered frames on ${route}`).toBeGreaterThan(0.00025);
    measurements.push({ route, changedPixels: changed, viewportPixels: total });
  }
  await writeFile(testInfo.outputPath('motion.json'), JSON.stringify(measurements, null, 2));
  expect(errors).toEqual([]);
});

test('request cards tilt, progress glows, and step transitions animate', async ({ page }, testInfo) => {
  await page.goto('/agendamento/');
  const card = page.locator('.quote-service').first();
  await card.scrollIntoViewIfNeeded();
  if ((page.viewportSize()?.width || 0) > 760) {
    const spotlight = page.locator('.cinematic-spotlight');
    await page.mouse.move(100, 150);
    const firstLight = await spotlight.evaluate(element => (element as HTMLElement).style.getPropertyValue('--pointer-x'));
    await page.mouse.move(420, 280);
    await expect.poll(() => spotlight.evaluate(element => (element as HTMLElement).style.getPropertyValue('--pointer-x'))).not.toBe(firstLight);
    await card.hover({ position: { x: 30, y: 30 } });
    await expect(card).not.toHaveCSS('transform', 'none');
    expect(await card.evaluate(element => (element as HTMLElement).style.getPropertyValue('--tilt-x'))).not.toBe('');
  }
  if (testInfo.project.use.hasTouch) await card.tap();
  else await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Automotivo Vidros do veículo/ }).click();
  await page.screenshot({ path: testInfo.outputPath('booking-services.png'), scale: 'css' });
  const [poses] = await Promise.all([
    page.evaluate(() => new Promise<string[]>((resolve) => {
      function onStart(event: AnimationEvent) {
        const scene = event.target;
        if (!(scene instanceof Element) || !scene.matches('.quote-step-scene')) return;
        document.removeEventListener('animationstart', onStart);
        const transforms = [getComputedStyle(scene).transform];
        scene.addEventListener('animationend', () => resolve(transforms), { once: true });
        function sample() {
          if (!scene?.isConnected || !scene.getAnimations().length) return;
          transforms.push(getComputedStyle(scene).transform);
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }
      document.addEventListener('animationstart', onStart);
    })),
    page.getByRole('button', { name: /CONTINUAR PARA VEÍCULO/ }).click()
  ]);
  expect(new Set(poses.filter(pose => pose.startsWith('matrix3d'))).size).toBeGreaterThan(1);
  await expect(page.getByRole('heading', { name: 'Fale um pouco sobre o veículo.' })).toBeVisible();
  expect(await page.locator('.quote-step-scene').count()).toBe(1);
  const rail = page.locator('.quote-progress-rail');
  await expect.poll(() => rail.evaluate(element => {
    const fill = element.firstElementChild!.getBoundingClientRect().width;
    return Math.round(100 * fill / element.getBoundingClientRect().width);
  })).toBe(50);
  await page.screenshot({ path: testInfo.outputPath('booking-vehicle.png'), scale: 'css' });
});

test('reduced motion keeps the form usable without ambient effects', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/agendamento/');
  await expect(page.locator('.cinematic-atmosphere')).toBeHidden();
  await page.getByRole('button', { name: /CONTINUAR PARA VEÍCULO/ }).click();
  await expect(page.locator('.quote-errors')).toContainText('Escolha pelo menos um serviço');
});
