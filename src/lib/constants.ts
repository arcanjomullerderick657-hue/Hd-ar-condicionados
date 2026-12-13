export const COMPANY_NAME = 'HD AR-CONDICIONADOS';
export const COMPANY_LOGO =
  '/assets/aistudio/9c7914cb-ef69-497e-bb75-b4665b8aca9f_7392659d.jpeg';
export const WHATSAPP_DISPLAY = '+55 (19) 98208-4771';
export const WHATSAPP_DIGITS = '5519982084771';
export const WHATSAPP_BASE_URL = `https://wa.me/${WHATSAPP_DIGITS}`;
export const WHATSAPP_SECONDARY_DISPLAY = '+55 (19) 99702-6926';
export const WHATSAPP_SECONDARY_DIGITS = '5519997026926';
export const WHATSAPP_SECONDARY_URL = `https://wa.me/${WHATSAPP_SECONDARY_DIGITS}`;
export const WHATSAPP_ROTATION_NUMBERS = [
  WHATSAPP_DIGITS,
  WHATSAPP_SECONDARY_DIGITS,
] as const;
export const INSTAGRAM_HANDLE = '@hd.ar-condicionado';
export const INSTAGRAM_URL = 'https://www.instagram.com/hd.ar-condicionado/';

export const IMAGES = {
  hero: '/src/assets/images/hero_clima_moderno_1797102937939.jpg',
  instalacao: '/assets/aistudio/11C4F318-6657-4B77-9A21-446C6D785B10_93add33d.png',
  higienizacao: '/assets/aistudio/0701090D-04B5-4CA3-8D5E-CB9ED2E8B010_acde2e86.png',
  manutencao: '/assets/aistudio/IMG_2068_b6ecb383.jpeg',
  venda: '/src/assets/images/servico_venda_1797102939745.jpg',
  equipe: '/assets/aistudio/05F27FE2-95F3-4F3D-927E-6514DB2FFE2A_7d7b1328.png',
} as const;

export function buildWhatsAppUrl(message?: string): string {
  if (!message) return '/api/whatsapp/redirect';
  return `/api/whatsapp/redirect?text=${encodeURIComponent(message)}`;
}

/**
 * Regra de equipamentos por horário:
 * 1 -> 1 | 2 -> 1 | 3 -> 2 | 4 -> 3 | 5 -> 4 | 6 -> 4 | 7 -> 4 | 8 -> 5 ...
 * Progressivamente para >= 5: 4 + Math.floor((n - 5) / 3)
 */
export function calculateRequiredSlots(equipmentCount: number): number {
  const n = Math.max(1, Math.floor(Number(equipmentCount) || 1));
  if (n <= 2) return 1;
  if (n === 3) return 2;
  if (n === 4) return 3;
  return 4 + Math.floor((n - 5) / 3);
}

export function formatSlotListPT(slots: string[]): string {
  if (!slots || slots.length === 0) return '';
  if (slots.length === 1) return slots[0];
  if (slots.length === 2) return `${slots[0]} e ${slots[1]}`;
  return `${slots.slice(0, -1).join(', ')} e ${slots[slots.length - 1]}`;
}

const WEEKDAYS_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export function formatDateBR(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateLongBR(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = WEEKDAYS_PT[dt.getUTCDay()];
  const monthName = MONTHS_PT[m - 1];
  return `${weekday}, ${String(d).padStart(2, '0')} de ${monthName} de ${y}`;
}

export function formatPhoneInputBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function getTodaySaoPauloStr(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}
