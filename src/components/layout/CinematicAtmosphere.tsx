'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

const cardSelector = '.cinematic-card, .contact-card, .empty-state, .product-card, .info-panel';

// A fixed seed keeps the same distributed field in the exported HTML and on hydration.
const particles = Array.from({ length: 42 }, (_, index) => {
  const x = ((index * 29 + 17) % 43) / 43;
  const y = ((index * 19 + 7) % 47) / 47;
  const depth = index % 3;
  const travelX = (x - .64) * (26 + depth * 15);
  const travelY = (y - .41) * (18 + depth * 12);

  return {
    '--particle-x': `${(x * 100).toFixed(1)}%`,
    '--particle-y': `${(y * 100).toFixed(1)}%`,
    '--travel-x': `${travelX.toFixed(2)}vmin`,
    '--travel-y': `${travelY.toFixed(2)}vmin`,
    '--tail-angle': `${Math.atan2(travelY, travelX).toFixed(2)}rad`,
    '--duration': `${(8.5 - depth * 1.65 + index % 4 * .27).toFixed(2)}s`,
    '--start': `${(-1.2 - index * 1.31).toFixed(2)}s`
  } as CSSProperties;
});

export default function CinematicAtmosphere() {
  const spotlight = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interactive = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let target: HTMLElement | null = null;
    let activeCard: HTMLElement | null = null;

    function clearTilt() {
      activeCard?.style.removeProperty('--tilt-x');
      activeCard?.style.removeProperty('--tilt-y');
      activeCard = null;
    }

    function paint() {
      frame = 0;
      if (activeCard !== target) clearTilt();

      const bounds = target?.getBoundingClientRect();
      spotlight.current?.style.setProperty('--pointer-x', `${pointerX}px`);
      spotlight.current?.style.setProperty('--pointer-y', `${pointerY}px`);
      if (!target || !bounds || !bounds.width || !bounds.height) return;

      activeCard = target;
      const x = Math.max(0, Math.min(1, (pointerX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (pointerY - bounds.top) / bounds.height));
      target.style.setProperty('--card-x', `${x * 100}%`);
      target.style.setProperty('--card-y', `${y * 100}%`);
      target.style.setProperty('--tilt-x', `${((.5 - y) * 8).toFixed(2)}deg`);
      target.style.setProperty('--tilt-y', `${((x - .5) * 9).toFixed(2)}deg`);
    }

    function onPointerMove(event: PointerEvent) {
      pointerX = event.clientX;
      pointerY = event.clientY;
      target = event.target instanceof Element ? event.target.closest<HTMLElement>(cardSelector) : null;
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function reset() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      target = null;
      clearTilt();
    }

    function syncPointer() {
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', reset);
      reset();
      if (interactive.matches) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', reset);
      }
    }

    syncPointer();
    interactive.addEventListener('change', syncPointer);
    return () => {
      interactive.removeEventListener('change', syncPointer);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', reset);
      reset();
    };
  }, []);

  return (
    <div className="cinematic-atmosphere" aria-hidden="true">
      <div className="cinematic-spotlight" ref={spotlight}/>
      <div className="cinematic-trails"><i/><i/><i/></div>
      <div className="cinematic-particles">
        {particles.map((style, index) => <i key={index} style={style}/>)}
      </div>
    </div>
  );
}
