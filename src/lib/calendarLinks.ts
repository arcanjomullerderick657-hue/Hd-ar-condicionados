import { COMPANY_NAME, WHATSAPP_DISPLAY, formatSlotListPT } from './constants';
import type { PublicBookingSummary } from '../types/booking';

function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToHHMMSS(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
}

function minutesToHHMM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getBookingTimeBounds(booking: {
  date: string;
  timeSlot: string;
  durationMinutes: number;
  reservedSlots: string[];
}) {
  const firstSlot = booking.reservedSlots[0] || booking.timeSlot;
  const startMin = parseTimeToMinutes(firstSlot);
  const endMin = startMin + Math.max(30, booking.durationMinutes || 60);
  return {
    startHHMM: minutesToHHMM(startMin),
    endHHMM: minutesToHHMM(endMin),
    startCompact: minutesToHHMMSS(startMin),
    endCompact: minutesToHHMMSS(endMin),
  };
}

function getCancellationUrl(code: string): string | null {
  if (typeof window === 'undefined') return null;
  return `${window.location.origin}/cancelar?code=${encodeURIComponent(code)}`;
}

export function buildCustomerGoogleCalendarUrl(booking: PublicBookingSummary): string {
  const { startCompact, endCompact } = getBookingTimeBounds(booking);
  const dateCompact = booking.date.replace(/-/g, '');
  const slotsFormatted = formatSlotListPT(booking.reservedSlots);
  const cancelUrl = getCancellationUrl(booking.code);

  const title = `${booking.service} - ${COMPANY_NAME}`;
  const detailsLines = [
    `Atendimento agendado com a ${COMPANY_NAME}.`,
    '',
    `Código da reserva: ${booking.code}`,
    `Equipamentos: ${booking.equipmentCount} aparelho(s)`,
    `Horários reservados: ${slotsFormatted}`,
    `Endereço: ${booking.customerAddress}`,
  ];
  if (booking.notes) {
    detailsLines.push(`Observações: ${booking.notes}`);
  }
  if (cancelUrl) {
    detailsLines.push('', `Gerenciar ou cancelar reserva: ${cancelUrl}`);
  }
  detailsLines.push(`Dúvidas ou atendimento WhatsApp: ${WHATSAPP_DISPLAY}`);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${dateCompact}T${startCompact}/${dateCompact}T${endCompact}`,
    ctz: 'America/Sao_Paulo',
    location: booking.customerAddress,
    details: detailsLines.join('\n'),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function formatUtcIcsStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadBookingIcsFile(booking: PublicBookingSummary): void {
  const { startHHMM, endHHMM } = getBookingTimeBounds(booking);
  const startDate = new Date(`${booking.date}T${startHHMM}:00-03:00`);
  const endDate = new Date(`${booking.date}T${endHHMM}:00-03:00`);
  const nowStamp = formatUtcIcsStamp(new Date());
  const slotsFormatted = formatSlotListPT(booking.reservedSlots);
  const cancelUrl = getCancellationUrl(booking.code);

  const description = [
    `Atendimento agendado com a ${COMPANY_NAME}.`,
    `Código da reserva: ${booking.code}`,
    `Equipamentos: ${booking.equipmentCount} aparelho(s)`,
    `Horários reservados: ${slotsFormatted}`,
    booking.notes ? `Observações: ${booking.notes}` : '',
    cancelUrl ? `Cancelar ou gerenciar: ${cancelUrl}` : '',
    `WhatsApp: ${WHATSAPP_DISPLAY}`,
  ]
    .filter(Boolean)
    .join('\n');

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HD AR-CONDICIONADOS//Agendamento//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.code}@hd-ar-condicionados`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatUtcIcsStamp(startDate)}`,
    `DTEND:${formatUtcIcsStamp(endDate)}`,
    `SUMMARY:${escapeIcsText(`${booking.service} - ${COMPANY_NAME}`)}`,
    `LOCATION:${escapeIcsText(booking.customerAddress)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `agendamento-${booking.code.toLowerCase()}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
