import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Layers,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  User,
} from 'lucide-react';
import {
  buildCustomerGoogleCalendarUrl,
  downloadBookingIcsFile,
} from '../lib/calendarLinks';
import {
  buildWhatsAppUrl,
  calculateRequiredSlots,
  formatDateBR,
  formatDateLongBR,
  formatPhoneInputBR,
  formatSlotListPT,
  getTodaySaoPauloStr,
} from '../lib/constants';
import { getRecentBookings, saveRecentBooking } from '../lib/recentBookings';
import type {
  DayAvailabilityResponse,
  MonthAvailabilityResponse,
  PublicBookingSummary,
} from '../types/booking';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const QUICK_EQUIPMENT_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8];

interface BookingSectionProps {
  onGoToCancel: (code?: string) => void;
}

export function BookingSection({ onGoToCancel }: BookingSectionProps) {
  const initialToday = useMemo(() => getTodaySaoPauloStr(), []);
  const [equipmentCount, setEquipmentCount] = useState<number>(1);
  const requiredSlots = useMemo(
    () => calculateRequiredSlots(equipmentCount),
    [equipmentCount]
  );

  const [viewYear, setViewYear] = useState(() => Number(initialToday.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(initialToday.slice(5, 7)));
  const [monthData, setMonthData] = useState<MonthAvailabilityResponse | null>(null);
  const [monthLoading, setMonthLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [dayData, setDayData] = useState<DayAvailabilityResponse | null>(null);
  const [dayLoading, setDayLoading] = useState(false);

  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [hoveredSlot, setHoveredSlot] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] =
    useState<PublicBookingSummary | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [recentActiveBooking, setRecentActiveBooking] =
    useState<PublicBookingSummary | null>(null);

  const fetchMonth = useCallback(
    async (
      year: number,
      month: number,
      equipCount: number,
      autoSelectFirstAvailable: boolean
    ) => {
      setMonthLoading(true);
      try {
        const res = await fetch(
          `/api/availability/month?year=${year}&month=${month}&equipmentCount=${equipCount}`
        );
        if (!res.ok) throw new Error('Falha ao carregar calendário.');
        const data = (await res.json()) as MonthAvailabilityResponse;
        setMonthData(data);

        if (autoSelectFirstAvailable) {
          const firstAvail = data.days.find((d) => d.status === 'available');
          if (firstAvail) {
            setSelectedDate(firstAvail.date);
          } else {
            const firstWeekday = data.days.find(
              (d) => d.status !== 'weekend' && d.status !== 'past'
            );
            setSelectedDate(firstWeekday?.date ?? '');
          }
        }
      } catch {
        setErrorMsg('Não foi possível carregar o calendário de disponibilidade.');
      } finally {
        setMonthLoading(false);
      }
    },
    []
  );

  const fetchDay = useCallback(async (dateStr: string, equipCount: number) => {
    if (!dateStr) {
      setDayData(null);
      return;
    }
    setDayLoading(true);
    try {
      const res = await fetch(
        `/api/availability?date=${encodeURIComponent(dateStr)}&equipmentCount=${equipCount}`
      );
      if (!res.ok) throw new Error('Falha ao carregar horários.');
      const data = (await res.json()) as DayAvailabilityResponse;
      setDayData(data);
      setSelectedSlot((prev) => {
        const stillValid = data.slots.some(
          (s) => s.time === prev && s.canStartBooking
        );
        return stillValid ? prev : '';
      });
    } catch {
      setErrorMsg('Não foi possível consultar os horários desta data.');
    } finally {
      setDayLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMonth(viewYear, viewMonth, equipmentCount, !selectedDate);
  }, [fetchMonth, viewYear, viewMonth, equipmentCount, selectedDate]);

  useEffect(() => {
    if (selectedDate) {
      fetchDay(selectedDate, equipmentCount);
    }
  }, [selectedDate, equipmentCount, fetchDay]);

  useEffect(() => {
    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchMonth(viewYear, viewMonth, equipmentCount, false);
        if (selectedDate) {
          fetchDay(selectedDate, equipmentCount);
        }
      }
    };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [fetchMonth, fetchDay, viewYear, viewMonth, equipmentCount, selectedDate]);

  useEffect(() => {
    const recents = getRecentBookings();
    if (recents.length === 0) return;
    let active = true;
    (async () => {
      for (const item of recents) {
        try {
          const res = await fetch(
            `/api/bookings/lookup?code=${encodeURIComponent(item.code)}`
          );
          if (!res.ok) continue;
          const data = (await res.json()) as PublicBookingSummary;
          if (active && data.status !== 'cancelled') {
            setRecentActiveBooking(data);
            break;
          }
        } catch {
          // Ignora falha silenciosamente
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleEquipmentCountChange = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(20, nextCount));
    setEquipmentCount(clamped);
    setSelectedSlot('');
    setHoveredSlot('');
    setErrorMsg(null);
  };

  const selectedSlotInfo = useMemo(() => {
    if (!dayData || !selectedSlot) return null;
    return dayData.slots.find((s) => s.time === selectedSlot) ?? null;
  }, [dayData, selectedSlot]);

  const previewSlotsSet = useMemo(() => {
    const activeTime = selectedSlot || hoveredSlot;
    if (!dayData || !activeTime) return new Set<string>();
    const found = dayData.slots.find((s) => s.time === activeTime && s.canStartBooking);
    return new Set(found?.consecutiveSlots ?? []);
  }, [dayData, selectedSlot, hoveredSlot]);

  const firstDayOffset = useMemo(() => {
    return new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    const todayYear = Number(initialToday.slice(0, 4));
    const todayMonth = Number(initialToday.slice(5, 7));
    if (viewYear === todayYear && viewMonth === todayMonth) return;

    const nextYear = viewMonth === 1 ? viewYear - 1 : viewYear;
    const nextMonth = viewMonth === 1 ? 12 : viewMonth - 1;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    setSelectedDate('');
    setSelectedSlot('');
  };

  const goNextMonth = () => {
    const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    setSelectedDate('');
    setSelectedSlot('');
  };

  const canGoPrevMonth = useMemo(() => {
    const todayYear = Number(initialToday.slice(0, 4));
    const todayMonth = Number(initialToday.slice(5, 7));
    return viewYear > todayYear || (viewYear === todayYear && viewMonth > todayMonth);
  }, [initialToday, viewYear, viewMonth]);

  const handleSelectAlternative = (altDate: string, startTime: string) => {
    const altYear = Number(altDate.slice(0, 4));
    const altMonth = Number(altDate.slice(5, 7));
    setViewYear(altYear);
    setViewMonth(altMonth);
    setSelectedDate(altDate);
    setSelectedSlot(startTime);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedDate) {
      setErrorMsg('Selecione uma data disponível no calendário.');
      return;
    }
    if (!selectedSlot || !selectedSlotInfo?.canStartBooking) {
      setErrorMsg(
        `Selecione um horário inicial com ${requiredSlots} horário(s) consecutivo(s) disponível(is).`
      );
      return;
    }
    if (customerName.trim().length < 3) {
      setErrorMsg('Informe seu nome completo.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Informe um telefone/WhatsApp válido com DDD.');
      return;
    }
    if (customerAddress.trim().length < 8) {
      setErrorMsg('Informe o endereço completo para o atendimento.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedDate,
          timeSlot: selectedSlot,
          equipmentCount,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerAddress: customerAddress.trim(),
          notes: notes.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorMsg(payload.error || 'Não foi possível concluir seu agendamento.');
        await fetchDay(selectedDate, equipmentCount);
        await fetchMonth(viewYear, viewMonth, equipmentCount, false);
        return;
      }

      const created = payload as PublicBookingSummary;
      setConfirmedBooking(created);
      setRecentActiveBooking(created);
      saveRecentBooking({
        code: created.code,
        date: created.date,
        timeSlot: created.timeSlot,
        equipmentCount: created.equipmentCount,
      });
      await fetchDay(selectedDate, equipmentCount);
      await fetchMonth(viewYear, viewMonth, equipmentCount, false);
    } catch {
      setErrorMsg('Erro de conexão ao confirmar agendamento. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetToNewBooking = () => {
    setConfirmedBooking(null);
    setEquipmentCount(1);
    setSelectedDate('');
    setSelectedSlot('');
    setHoveredSlot('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setNotes('');
    setErrorMsg(null);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API indisponível; o código continua visível na tela
    }
  };

  const buildConfirmationWhatsAppLink = (booking: PublicBookingSummary) => {
    const slotsFormatted = formatSlotListPT(booking.reservedSlots);
    const lines = [
      'Olá, HD AR-CONDICIONADOS! Acabei de realizar um agendamento de higienização pelo site.',
      '',
      `*Código da reserva:* ${booking.code}`,
      `*Serviço:* ${booking.service}`,
      `*Quantidade de equipamentos:* ${booking.equipmentCount} aparelho(s)`,
      `*Horários reservados:* ${slotsFormatted} (${booking.slotsCount} horário${booking.slotsCount > 1 ? 's' : ''})`,
      `*Cliente:* ${booking.customerName}`,
      `*Data:* ${formatDateBR(booking.date)} (${formatDateLongBR(booking.date)})`,
      `*Endereço:* ${booking.customerAddress}`,
    ];
    if (booking.notes) {
      lines.push(`*Observações:* ${booking.notes}`);
    }
    if (typeof window !== 'undefined') {
      lines.push(
        '',
        `Precisa cancelar ou consultar? Acesse: ${window.location.origin}/cancelar?code=${encodeURIComponent(booking.code)}`
      );
    }
    return buildWhatsAppUrl(lines.join('\n'));
  };

  return (
    <section
      id="agendamento"
      className="border-t border-slate-200/80 bg-slate-50 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              Agendamento Online — Higienização
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 text-balance sm:text-4xl">
              Agende a higienização do seu ar-condicionado
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Informe primeiro quantos equipamentos serão higienizados. O sistema calcula
              automaticamente os horários consecutivos necessários entre 08h e 17h, de
              segunda a sexta-feira.
            </p>
          </div>

          {!confirmedBooking && (
            <div className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5 lg:items-end">
              {recentActiveBooking ? (
                <>
                  <p className="text-xs text-slate-600">
                    Reserva recente neste aparelho:{' '}
                    <span className="font-mono font-bold text-slate-950 tabular-nums">
                      {recentActiveBooking.code}
                    </span>{' '}
                    · {formatDateBR(recentActiveBooking.date)} às{' '}
                    {recentActiveBooking.timeSlot}
                  </p>
                  <button
                    type="button"
                    onClick={() => onGoToCancel(recentActiveBooking.code)}
                    className="cursor-pointer text-xs font-semibold text-red-700 underline-offset-4 hover:underline"
                  >
                    Cancelar esta reserva com 1 clique →
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs text-slate-600">
                    Já realizou um agendamento e precisa desmarcar?
                  </p>
                  <button
                    type="button"
                    onClick={() => onGoToCancel()}
                    className="cursor-pointer text-xs font-semibold text-blue-700 underline-offset-4 hover:underline"
                  >
                    Consultar ou cancelar agendamento →
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {confirmedBooking ? (
          /* Tela de Confirmação do Agendamento */
          <div className="mt-10 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm sm:p-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-emerald-700">
                    Agendamento registrado com sucesso
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-slate-950">
                    Sua reserva de higienização foi confirmada no sistema
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Todos os horários necessários foram bloqueados exclusivamente para o
                    seu atendimento. Envie os dados para nosso WhatsApp oficial abaixo.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-start rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-4 lg:items-end">
                <span className="text-xs font-medium text-blue-800">
                  Código único da reserva
                </span>
                <div className="mt-1 flex items-center gap-2.5">
                  <span className="font-mono text-2xl font-bold tracking-wider text-slate-950 tabular-nums">
                    {confirmedBooking.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(confirmedBooking.code)}
                    aria-label="Copiar código da reserva"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-blue-200 bg-white text-blue-700 transition-colors hover:bg-blue-100"
                  >
                    {copiedCode ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 border-y border-slate-200 py-6 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <p className="text-xs font-medium text-slate-500">Cliente</p>
                <p className="mt-1 text-sm font-semibold text-slate-950">
                  {confirmedBooking.customerName}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Data</p>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                  {formatDateBR(confirmedBooking.date)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Horários reservados ({confirmedBooking.slotsCount})
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-blue-700 tabular-nums">
                  {formatSlotListPT(confirmedBooking.reservedSlots)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Equipamentos ({confirmedBooking.equipmentCount})
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-950">
                  {confirmedBooking.service}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Endereço informado</p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {confirmedBooking.customerAddress}
                </p>
              </div>
            </div>

            {confirmedBooking.notes && (
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                <span className="font-semibold text-slate-900">Observações: </span>
                {confirmedBooking.notes}
              </div>
            )}

            <div className="mt-8 flex flex-col gap-4 border-t border-slate-200 pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={buildConfirmationWhatsAppLink(confirmedBooking)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-800"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>Enviar confirmação pelo WhatsApp</span>
                </a>

                <a
                  href={buildCustomerGoogleCalendarUrl(confirmedBooking)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm font-semibold text-blue-800 whitespace-nowrap transition-colors hover:bg-blue-100"
                >
                  <CalendarPlus className="h-4 w-4 shrink-0" />
                  <span>Adicionar ao Google Agenda</span>
                </a>

                <button
                  type="button"
                  onClick={() => downloadBookingIcsFile(confirmedBooking)}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Salvar arquivo (.ics)</span>
                </button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={handleResetToNewBooking}
                  className="cursor-pointer text-left text-sm font-semibold text-slate-700 underline-offset-4 hover:text-blue-700 hover:underline"
                >
                  Fazer outro agendamento
                </button>

                <button
                  type="button"
                  onClick={() => onGoToCancel(confirmedBooking.code)}
                  className="cursor-pointer text-left text-sm font-medium text-slate-600 underline-offset-4 hover:text-blue-700 hover:underline sm:text-right"
                >
                  Precisa cancelar? Gerenciar reserva
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-10 space-y-6">
            {/* PASSO 1: QUANTIDADE DE EQUIPAMENTOS (OBRIGATÓRIO ANTES DO HORÁRIO) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-blue-700" />
                    <h3 className="font-display text-lg font-semibold text-slate-950">
                      1. Informe a quantidade de equipamentos
                    </h3>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    A quantidade de aparelhos define quantos horários consecutivos serão
                    reservados na agenda.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_EQUIPMENT_COUNTS.map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        onClick={() => handleEquipmentCountChange(qty)}
                        className={`h-10 min-w-[40px] cursor-pointer rounded-lg border px-2.5 font-mono text-sm font-semibold tabular-nums transition-colors ${
                          equipmentCount === qty
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-blue-600 hover:bg-blue-50'
                        }`}
                      >
                        {qty}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 sm:self-auto">
                    <button
                      type="button"
                      aria-label="Diminuir quantidade de equipamentos"
                      disabled={equipmentCount <= 1}
                      onClick={() => handleEquipmentCountChange(equipmentCount - 1)}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-[84px] text-center font-mono text-sm font-bold text-slate-950 tabular-nums">
                      {equipmentCount} {equipmentCount === 1 ? 'aparelho' : 'aparelhos'}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar quantidade de equipamentos"
                      disabled={equipmentCount >= 20}
                      onClick={() => handleEquipmentCountChange(equipmentCount + 1)}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm">
                <span className="font-medium text-blue-950">
                  Cálculo automático para{' '}
                  <strong className="font-mono tabular-nums">{equipmentCount}</strong>{' '}
                  {equipmentCount === 1 ? 'equipamento' : 'equipamentos'}:
                </span>
                <span className="font-mono text-sm font-bold text-blue-800 tabular-nums">
                  {requiredSlots}{' '}
                  {requiredSlots === 1
                    ? 'horário necessário'
                    : 'horários consecutivos necessários'}
                </span>
              </div>
            </div>

            {/* PASSOS 2, 3 E FORMULÁRIO */}
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Coluna Esquerda: Calendário + Horários */}
              <div className="space-y-6 lg:col-span-6">
                {/* Calendário */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
                    <div className="flex items-center gap-2.5">
                      <Calendar className="h-5 w-5 text-blue-700" />
                      <h3 className="font-display text-lg font-semibold text-slate-950">
                        2. Escolha uma data disponível
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={goPrevMonth}
                        disabled={!canGoPrevMonth}
                        aria-label="Mês anterior"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="min-w-[130px] text-center text-sm font-semibold capitalize text-slate-900">
                        {MONTH_NAMES[viewMonth - 1]} {viewYear}
                      </span>
                      <button
                        type="button"
                        onClick={goNextMonth}
                        aria-label="Próximo mês"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">
                    {WEEKDAY_HEADERS.map((wd) => (
                      <div key={wd} className="py-1.5">
                        {wd}
                      </div>
                    ))}
                  </div>

                  {monthLoading ? (
                    <div className="mt-2 grid grid-cols-7 gap-1.5">
                      {Array.from({ length: 35 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-11 animate-pulse rounded-lg bg-slate-100"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="mt-2 grid grid-cols-7 gap-1.5">
                      {Array.from({ length: firstDayOffset }).map((_, idx) => (
                        <div key={`empty-${idx}`} className="h-11" />
                      ))}

                      {monthData?.days.map((day) => {
                        const dayNum = Number(day.date.slice(8, 10));
                        const isSelected = selectedDate === day.date;
                        const isAvailable = day.status === 'available';
                        const isWeekend = day.status === 'weekend';
                        const isWeekdayClickable =
                          !isWeekend &&
                          day.status !== 'past' &&
                          day.status !== 'beyond';

                        return (
                          <button
                            key={day.date}
                            type="button"
                            disabled={!isWeekdayClickable}
                            onClick={() => {
                              setSelectedDate(day.date);
                              setSelectedSlot('');
                              setHoveredSlot('');
                              setErrorMsg(null);
                            }}
                            title={
                              isWeekend
                                ? 'Sem atendimento aos finais de semana'
                                : day.status === 'blocked'
                                  ? 'Data bloqueada pela agenda'
                                  : isAvailable
                                    ? `${day.availableStartCount} opção(ões) de início para ${requiredSlots} horário(s)`
                                    : 'Sem horários consecutivos suficientes nesta data'
                            }
                            className={`flex h-11 flex-col items-center justify-center rounded-lg font-mono text-sm tabular-nums transition-colors ${
                              isSelected
                                ? 'cursor-pointer bg-blue-700 font-bold text-white shadow-sm'
                                : isAvailable
                                  ? 'cursor-pointer border border-slate-200 bg-white font-medium text-slate-900 hover:border-blue-600 hover:bg-blue-50'
                                  : isWeekdayClickable
                                    ? 'cursor-pointer border border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
                                    : isWeekend
                                      ? 'cursor-not-allowed bg-slate-100/70 text-slate-400'
                                      : 'cursor-not-allowed bg-slate-100 text-slate-400 line-through'
                            }`}
                          >
                            <span>{dayNum}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-slate-300 bg-white" />
                      Disponível
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-blue-700" />
                      Selecionada
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-amber-300 bg-amber-100" />
                      Sem bloco consecutivo suficiente
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-slate-200" />
                      Fim de semana / Indisponível
                    </span>
                  </div>
                </div>

                {/* Horários */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
                    <div className="flex items-center gap-2.5">
                      <Clock className="h-5 w-5 text-blue-700" />
                      <h3 className="font-display text-lg font-semibold text-slate-950">
                        3. Escolha o primeiro horário disponível
                      </h3>
                    </div>
                    {selectedDate && (
                      <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
                        {formatDateBR(selectedDate)}
                      </span>
                    )}
                  </div>

                  {dayLoading ? (
                    <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-12 animate-pulse rounded-xl bg-slate-100"
                        />
                      ))}
                    </div>
                  ) : !selectedDate ? (
                    <p className="mt-4 text-sm text-slate-500">
                      Selecione uma data no calendário acima para visualizar os horários.
                    </p>
                  ) : dayData?.isWeekend ? (
                    <p className="mt-4 text-sm text-slate-600">
                      Não realizamos atendimentos aos sábados e domingos. Escolha um dia
                      útil de segunda a sexta-feira.
                    </p>
                  ) : dayData?.isDayBlocked ? (
                    <div className="mt-4 space-y-3">
                      <p className="text-sm text-slate-600">
                        Esta data está bloqueada na agenda
                        {dayData.blockReason ? ` (${dayData.blockReason})` : ''}.
                      </p>
                      {dayData.alternatives.length > 0 && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                          <p className="text-xs font-semibold text-blue-950">
                            Próximas opções disponíveis para {equipmentCount}{' '}
                            {equipmentCount === 1 ? 'equipamento' : 'equipamentos'}:
                          </p>
                          <div className="mt-2.5 flex flex-col gap-2">
                            {dayData.alternatives.map((alt) => (
                              <button
                                key={`${alt.date}-${alt.firstStartTime}`}
                                type="button"
                                onClick={() =>
                                  handleSelectAlternative(alt.date, alt.firstStartTime)
                                }
                                className="flex cursor-pointer items-center justify-between rounded-lg border border-blue-200 bg-white px-3 py-2 text-left text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50"
                              >
                                <span className="font-mono tabular-nums">
                                  {formatDateBR(alt.date)} · início às {alt.firstStartTime}
                                </span>
                                <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                                  ({formatSlotListPT(alt.consecutiveSlots)})
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : dayData && dayData.slots.length > 0 ? (
                    <>
                      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                        {dayData.slots.map((slot) => {
                          const isStartPicked = selectedSlot === slot.time;
                          const isInSelectedBlock = previewSlotsSet.has(slot.time);
                          const canClick = slot.canStartBooking;

                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!canClick}
                              onMouseEnter={() => {
                                if (canClick) setHoveredSlot(slot.time);
                              }}
                              onMouseLeave={() => setHoveredSlot('')}
                              onClick={() => {
                                setSelectedSlot(slot.time);
                                setErrorMsg(null);
                              }}
                              className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-2 font-mono text-sm tabular-nums transition-colors ${
                                isStartPicked
                                  ? 'cursor-pointer border-blue-700 bg-blue-700 font-bold text-white'
                                  : isInSelectedBlock
                                    ? 'cursor-pointer border-blue-500 bg-blue-100 font-semibold text-blue-950'
                                    : canClick
                                      ? 'cursor-pointer border-slate-200 bg-white font-medium text-slate-900 hover:border-blue-600 hover:bg-blue-50'
                                      : slot.available && slot.reason === 'insufficient'
                                        ? 'cursor-not-allowed border-amber-200 bg-amber-50/70 text-amber-800'
                                        : 'cursor-not-allowed border-slate-100 bg-slate-100 text-slate-400'
                              }`}
                            >
                              <span>{slot.time}</span>
                              {!canClick && (
                                <span className="font-sans text-[10px] font-medium">
                                  {slot.reason === 'booked'
                                    ? 'Ocupado'
                                    : slot.reason === 'blocked'
                                      ? 'Bloqueado'
                                      : slot.reason === 'past'
                                        ? 'Encerrado'
                                        : 'Insuficiente'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {selectedSlotInfo && selectedSlotInfo.canStartBooking ? (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-950">
                          <p className="font-semibold">
                            Horários reservados automaticamente para este atendimento:
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-800 tabular-nums">
                            {formatSlotListPT(selectedSlotInfo.consecutiveSlots)}
                          </p>
                        </div>
                      ) : !dayData.hasSufficientConsecutive ? (
                        <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                          <div className="flex items-start gap-2.5">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                            <div>
                              <p className="font-semibold">
                                Sem horários consecutivos suficientes nesta data
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                                Para higienizar {equipmentCount}{' '}
                                {equipmentCount === 1 ? 'equipamento' : 'equipamentos'},
                                são necessários {requiredSlots} horários consecutivos
                                livres. Esta data não possui sequência livre suficiente.
                              </p>
                            </div>
                          </div>

                          {dayData.alternatives.length > 0 ? (
                            <div className="space-y-2 pt-1">
                              <p className="text-xs font-semibold text-amber-950">
                                Outras opções disponíveis encontradas na agenda:
                              </p>
                              {dayData.alternatives.map((alt) => (
                                <button
                                  key={`${alt.date}-${alt.firstStartTime}`}
                                  type="button"
                                  onClick={() =>
                                    handleSelectAlternative(alt.date, alt.firstStartTime)
                                  }
                                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-900 transition-colors hover:border-blue-600 hover:bg-blue-50"
                                >
                                  <span className="font-mono text-blue-800 tabular-nums">
                                    {formatDateBR(alt.date)} · início {alt.firstStartTime}
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                                    {formatSlotListPT(alt.consecutiveSlots)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="pt-1">
                              <a
                                href={buildWhatsAppUrl(
                                  `Olá! Gostaria de verificar disponibilidade para higienização de ${equipmentCount} equipamentos.`
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 underline"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>
                                  Consultar horário especial pelo WhatsApp oficial
                                </span>
                              </a>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-slate-500">
                          Clique no primeiro horário desejado para reservar os{' '}
                          <span className="font-mono font-semibold text-slate-700">
                            {requiredSlots}
                          </span>{' '}
                          {requiredSlots === 1
                            ? 'horário necessário'
                            : 'horários consecutivos necessários'}
                          .
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-4 text-sm text-slate-600">
                      Nenhum horário disponível para esta data. Selecione outro dia útil.
                    </p>
                  )}
                </div>
              </div>

              {/* Coluna Direita: Formulário de Dados do Cliente */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 lg:col-span-6"
              >
                <div className="border-b border-slate-200/80 pb-4">
                  <h3 className="font-display text-lg font-semibold text-slate-950">
                    4. Dados para atendimento
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Preencha as informações abaixo para concluir sua reserva de
                    higienização.
                  </p>
                </div>

                {/* Resumo dinâmico */}
                <div className="mt-5 space-y-1.5 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-blue-950">
                      Higienização · {equipmentCount}{' '}
                      {equipmentCount === 1 ? 'equipamento' : 'equipamentos'}
                    </span>
                    <span className="font-mono text-xs font-semibold text-blue-800 tabular-nums">
                      {requiredSlots}{' '}
                      {requiredSlots === 1 ? 'horário' : 'horários consecutivos'}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-slate-700 tabular-nums">
                    {selectedDate
                      ? selectedSlotInfo?.canStartBooking
                        ? `Data ${formatDateBR(selectedDate)} · Horários: ${formatSlotListPT(selectedSlotInfo.consecutiveSlots)}`
                        : `Data ${formatDateBR(selectedDate)} · Selecione o horário de início`
                      : 'Escolha a data e o horário inicial'}
                  </p>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="booking-name"
                      className="flex items-center gap-1.5 text-sm font-medium text-slate-800"
                    >
                      <User className="h-4 w-4 text-slate-400" />
                      <span>Nome completo *</span>
                    </label>
                    <input
                      id="booking-name"
                      type="text"
                      required
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ex: Maria Clara Oliveira"
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="booking-phone"
                      className="flex items-center gap-1.5 text-sm font-medium text-slate-800"
                    >
                      <MessageCircle className="h-4 w-4 text-slate-400" />
                      <span>Telefone / WhatsApp *</span>
                    </label>
                    <input
                      id="booking-phone"
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) =>
                        setCustomerPhone(formatPhoneInputBR(e.target.value))
                      }
                      placeholder="(19) 99999-9999"
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="booking-address"
                      className="flex items-center gap-1.5 text-sm font-medium text-slate-800"
                    >
                      <MapPin className="h-4 w-4 text-slate-400" />
                      <span>Endereço completo *</span>
                    </label>
                    <input
                      id="booking-address"
                      type="text"
                      required
                      maxLength={250}
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="Rua, número, complemento, bairro e cidade"
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="booking-notes"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Observações (opcional)
                    </label>
                    <textarea
                      id="booking-notes"
                      rows={3}
                      maxLength={500}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Detalhes sobre os aparelhos, acesso ao local, melhor referência..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-6 flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Confirmando reserva...' : 'Confirmar Agendamento'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
