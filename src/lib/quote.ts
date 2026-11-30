import { z } from 'zod';
import { services } from '../data/services';
import { quickQuestions } from '../data/quoteQuestions';
import { business } from '../config/business';

const clean = (value: string) => value.replace(/[\r\n]+/g, ' ').replace(/[*`_~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 500);
export const customerSchema = z.object({
  name: z.string().trim().min(3, 'Informe seu nome completo.').max(100),
  phone: z.string().refine((value) => value.replace(/\D/g, '').length >= 10 && value.replace(/\D/g, '').length <= 11, 'Informe um WhatsApp com DDD.'),
  city: z.string().trim().max(100),
  neighborhood: z.string().trim().max(100).optional(),
  date: z.string().optional(),
  period: z.enum(['Manhã', 'Tarde', 'Sem preferência']),
  notes: z.string().max(500).optional()
});
export const vehicleSchema = z.object({
  type: z.string(),
  model: z.string().min(2, 'Informe o modelo.'),
  year: z.string().regex(/^(19|20)\d{2}$/, 'Informe um ano válido.'),
  color: z.string().optional()
});
const dimensionSchema = z.string().trim()
  .refine(value => /^\d{1,4}(?:[.,]\d{1,2})?$/.test(value) && Number(value.replace(',', '.')) > 0, 'Informe uma medida maior que zero em centímetros.');
export const residentialMeasureSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do espaço.').max(80, 'Use até 80 caracteres no nome.'),
  width: dimensionSchema,
  height: dimensionSchema
});
export type Customer = z.infer<typeof customerSchema>;
export type Vehicle = z.infer<typeof vehicleSchema>;
export type ResidentialMeasure = z.infer<typeof residentialMeasureSchema>;
export type FilmApplication = 'residencial' | 'automotivo';
export type Quote = { mode: 'orcamento' | 'agendamento'; customer: Customer; vehicle: Vehicle; services: string[]; answers: Record<string, Record<string, unknown>>; filmApplication: FilmApplication | ''; measurements: ResidentialMeasure[] };

function formatDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return clean(value);
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function buildQuoteMessage(quote: Quote): string {
  const { customer, vehicle } = quote;
  const needsVehicle = quote.services.some(slug => slug !== 'insulfilm') || quote.filmApplication !== 'residencial';
  const lines = [
    '🚘 *ALPHA FUMÊ E FARÓIS*',
    '',
    `Olá! Vim pelo site e gostaria de solicitar ${quote.mode === 'agendamento' ? 'um agendamento' : 'um orçamento'}.`,
    '', '━━━━━━━━━━━━━━━━', '👤 *DADOS DO CLIENTE*',
    `• Nome: ${clean(customer.name)}`, `• WhatsApp: ${clean(customer.phone)}`,
    ...(customer.city ? [`• Cidade: ${clean(customer.city)}`] : []),
    ...(customer.neighborhood ? [`• Bairro: ${clean(customer.neighborhood)}`] : [])
  ];
  if (needsVehicle) lines.push(
    '', '🚗 *DADOS DO VEÍCULO*',
    ...(vehicle.type ? [`• Categoria: ${clean(vehicle.type)}`] : []),
    `• Modelo: ${clean(vehicle.model)}`, `• Ano: ${clean(vehicle.year)}`,
    ...(vehicle.color ? [`• Cor: ${clean(vehicle.color)}`] : [])
  );
  quote.services.forEach((slug) => {
    const service = services.find((item) => item.slug === slug);
    const question = quickQuestions[slug];
    if (!service || !question) return;
    const answers = quote.answers[slug] || {};
    lines.push('', '━━━━━━━━━━━━━━━━', `*${service.name.toUpperCase()}*`);
    if (slug === 'insulfilm' && quote.filmApplication) {
      lines.push(`• Aplicação: ${quote.filmApplication === 'residencial' ? 'Residencial' : 'Automotivo'}`);
    }
    const value = answers[question.key];
    if (value !== undefined && value !== '' && (!Array.isArray(value) || value.length)) {
      lines.push(`• ${clean(question.label)}: ${clean(Array.isArray(value) ? value.join(', ') : String(value))}`);
    }
    if (slug === 'insulfilm' && quote.filmApplication === 'residencial') {
      lines.push('• Medidas (largura × altura):');
      quote.measurements.forEach(measure => lines.push(`  - ${clean(measure.name)}: ${clean(measure.width)} × ${clean(measure.height)} cm`));
    }
  });
  if (customer.date || customer.period !== 'Sem preferência') {
    lines.push('', '📅 *PREFERÊNCIA DE ATENDIMENTO*');
    if (customer.date) lines.push(`• Data: ${formatDate(customer.date)}`);
    lines.push(`• Período: ${customer.period}`);
  }
  if (customer.notes) lines.push('', '📝 *OBSERVAÇÕES GERAIS*', clean(customer.notes));
  lines.push('', '━━━━━━━━━━━━━━━━', '📲 Aguardo retorno para confirmar valores e disponibilidade. Obrigado!');
  return lines.join('\n');
}

export function whatsappUrl(message: string): string {
  return `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(message)}`;
}
