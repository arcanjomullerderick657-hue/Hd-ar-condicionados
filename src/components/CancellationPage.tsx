import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Download,
  Hash,
  MessageCircle,
  Phone,
  Search,
  XCircle,
} from 'lucide-react';
import {
  buildCustomerGoogleCalendarUrl,
  downloadBookingIcsFile,
} from '../lib/calendarLinks';
import {
  buildWhatsAppUrl,
  formatDateBR,
  formatDateLongBR,
  formatPhoneInputBR,
  formatSlotListPT,
  getTodaySaoPauloStr,
} from '../lib/constants';
import {
  getRecentBookings,
  removeRecentBookingCode,
} from '../lib/recentBookings';
import type { PublicBookingSummary } from '../types/booking';

interface CancellationPageProps {
  initialCode?: string;
  onBackHome: () => void;
  onGoToBooking?: () => void;
}

type SearchMode = 'code' | 'phone';

export function CancellationPage({
  initialCode = '',
  onBackHome,
  onGoToBooking,
}: CancellationPageProps) {
  const [searchMode, setSearchMode] = useState<SearchMode>('code');
  const [codeInput, setCodeInput] = useState(initialCode);
  const [phoneInput, setPhoneInput] = useState('');
  const [dateInput, setDateInput] = useState(() => getTodaySaoPauloStr());

  const [recentActive, setRecentActive] = useState<PublicBookingSummary[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [phoneMatches, setPhoneMatches] = useState<PublicBookingSummary[]>([]);
  const [booking, setBooking] = useState<PublicBookingSummary | null>(null);
  const [cancelledSuccess, setCancelledSuccess] = useState(false);

  // Carrega reservas recentes salvas neste aparelho e filtra apenas as ainda ativas
  useEffect(() => {
    const recents = getRecentBookings();
    if (recents.length === 0) return;

    let active = true;
    setRecentLoading(true);
    (async () => {
      const results: PublicBookingSummary[] = [];
      for (const item of recents) {
        try {
          const res = await fetch(
            `/api/bookings/lookup?code=${encodeURIComponent(item.code)}`
          );
          if (!res.ok) continue;
          const data = (await res.json()) as PublicBookingSummary;
          if (data.status !== 'cancelled') {
            results.push(data);
          } else {
            removeRecentBookingCode(item.code);
          }
        } catch {
          // Ignora falha pontual
        }
      }
      if (active) {
        setRecentActive(results);
        setRecentLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const performCodeLookup = async (codeToSearch: string) => {
    const clean = codeToSearch.trim().toUpperCase();
    if (!clean) {
      setErrorMsg('Informe o código único da sua reserva.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setPhoneMatches([]);
    setCancelledSuccess(false);
    try {
      const res = await fetch(
        `/api/bookings/lookup?code=${encodeURIComponent(clean)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setBooking(null);
        setErrorMsg(data.error || 'Reserva não encontrada.');
        return;
      }
      setBooking(data as PublicBookingSummary);
    } catch {
      setErrorMsg('Erro de conexão ao buscar a reserva.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode.trim()) {
      const clean = initialCode.trim().toUpperCase();
      setSearchMode('code');
      setCodeInput(clean);
      performCodeLookup(clean);
    }
  }, [initialCode]);

  const handleCodeLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performCodeLookup(codeInput);
  };

  const handlePhoneLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBooking(null);
    setPhoneMatches([]);
    setCancelledSuccess(false);

    if (phoneInput.replace(/\D/g, '').length < 10) {
      setErrorMsg('Informe o telefone/WhatsApp completo com DDD usado no agendamento.');
      return;
    }
    if (!dateInput) {
      setErrorMsg('Informe a data do agendamento.');
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({
        phone: phoneInput.trim(),
        date: dateInput,
      });
      const res = await fetch(`/api/bookings/lookup-by-phone?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Nenhum agendamento encontrado.');
        return;
      }
      const list = (data.bookings || []) as PublicBookingSummary[];
      if (list.length === 1) {
        setBooking(list[0]);
      } else {
        setPhoneMatches(list);
      }
    } catch {
      setErrorMsg('Erro de conexão ao buscar seu agendamento.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelReservation = async (targetBooking: PublicBookingSummary) => {
    setCancellingCode(targetBooking.code);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/bookings/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: targetBooking.code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Não foi possível cancelar o agendamento.');
        return;
      }

      const updated = data as PublicBookingSummary;
      setBooking(updated);
      setPhoneMatches([]);
      setCancelledSuccess(true);
      removeRecentBookingCode(targetBooking.code);
      setRecentActive((prev) => prev.filter((item) => item.code !== targetBooking.code));
    } catch {
      setErrorMsg('Erro de conexão ao cancelar a reserva.');
    } finally {
      setCancellingCode(null);
    }
  };

  const statusLabel = (status: PublicBookingSummary['status']) => {
    if (status === 'confirmed') return 'Confirmado';
    if (status === 'cancelled') return 'Cancelado';
    return 'Pendente';
  };

  return (
    <main className="min-h-[calc(100vh-12rem)] bg-slate-50 py-10 sm:py-16">
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para a página inicial</span>
        </button>

        {/* Atalho automático: reservas recentes feitas neste aparelho */}
        {!cancelledSuccess && (recentLoading || recentActive.length > 0) && (
          <div className="mt-6 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  Acesso Rápido Neste Aparelho
                </p>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-950">
                  Suas reservas ativas encontradas
                </h2>
              </div>
            </div>

            {recentLoading ? (
              <p className="mt-3 text-xs text-slate-500">
                Verificando agendamentos recentes neste dispositivo...
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {recentActive.map((item) => {
                  const isBusy = cancellingCode === item.code;
                  return (
                    <div
                      key={item.code}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-blue-700 tabular-nums">
                            {item.code}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatDateBR(item.date)} · {formatSlotListPT(item.reservedSlots)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-800">
                          {item.customerName} ({item.equipmentCount}{' '}
                          {item.equipmentCount === 1 ? 'equipamento' : 'equipamentos'})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setBooking(item);
                            setCancelledSuccess(false);
                            setErrorMsg(null);
                          }}
                          className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          Ver detalhes
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancelReservation(item)}
                          className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-red-700 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {isBusy ? 'Cancelando...' : 'Cancelar agora'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-xs font-semibold tracking-wide text-blue-700">
            Autoatendimento
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Cancelar Agendamento
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Localize sua reserva pelo código ou pelo telefone e data informados no
            agendamento. Todos os horários vinculados são liberados na hora.
          </p>

          {/* Alternância simples entre busca por Código ou por Telefone + Data */}
          <div className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setSearchMode('code');
                setErrorMsg(null);
              }}
              className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${
                searchMode === 'code'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Hash className="h-4 w-4 shrink-0" />
              <span>Tenho o código</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchMode('phone');
                setErrorMsg(null);
              }}
              className={`flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${
                searchMode === 'phone'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span>Esqueci o código</span>
            </button>
          </div>

          {searchMode === 'code' ? (
            <form
              onSubmit={handleCodeLookupSubmit}
              className="mt-5 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Digite o código (ex: HD-A1B2C3)"
                aria-label="Código único da reserva"
                className="h-12 flex-1 rounded-xl border border-slate-300 bg-white px-4 font-mono text-sm uppercase tracking-wider text-slate-950 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>{loading ? 'Buscando...' : 'Localizar Reserva'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handlePhoneLookupSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cancel-phone"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>WhatsApp / Telefone usado</span>
                  </label>
                  <input
                    id="cancel-phone"
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) =>
                      setPhoneInput(formatPhoneInputBR(e.target.value))
                    }
                    placeholder="(19) 99999-9999"
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-950 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cancel-date"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span>Data do atendimento</span>
                  </label>
                  <input
                    id="cancel-date"
                    type="date"
                    required
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>
                  {loading
                    ? 'Procurando agendamento...'
                    : 'Buscar meu agendamento'}
                </span>
              </button>
            </form>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Lista quando há mais de 1 reserva para o mesmo telefone e data */}
          {phoneMatches.length > 1 && !booking && (
            <div className="mt-6 border-t border-slate-200 pt-5 space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                Encontramos {phoneMatches.length} agendamentos ativos nesta data:
              </p>
              {phoneMatches.map((item) => {
                const isBusy = cancellingCode === item.code;
                return (
                  <div
                    key={item.code}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-blue-700 tabular-nums">
                        {item.code} · {formatSlotListPT(item.reservedSlots)}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-900">
                        {item.customerName} · {item.customerAddress}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCancelReservation(item)}
                      className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-red-700 disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>
                        {isBusy ? 'Cancelando...' : 'Cancelar este horário'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {booking && (
            <div className="mt-8 border-t border-slate-200 pt-6">
              {cancelledSuccess && (
                <div className="mb-6 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                    <div>
                      <p className="font-semibold">
                        Agendamento cancelado com sucesso
                      </p>
                      <p className="mt-0.5 text-emerald-800">
                        Todos os horários vinculados ({formatSlotListPT(booking.reservedSlots)}) do dia{' '}
                        {formatDateBR(booking.date)} foram automaticamente liberados na agenda.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {onGoToBooking && (
                      <button
                        type="button"
                        onClick={onGoToBooking}
                        className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        Escolher nova data e horário
                      </button>
                    )}
                    <a
                      href={buildWhatsAppUrl(
                        `Olá, HD AR-CONDICIONADOS! Cancelei meu agendamento (${booking.code}) pelo site.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Falar no WhatsApp</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-500">Código da reserva</p>
                  <p className="font-mono text-lg font-bold text-slate-950 tabular-nums">
                    {booking.code}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500">Status atual</p>
                  <p
                    className={`text-sm font-semibold ${
                      booking.status === 'cancelled'
                        ? 'text-red-700'
                        : booking.status === 'confirmed'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {statusLabel(booking.status)}
                  </p>
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Cliente</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {booking.customerName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Data e Horários Reservados
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatDateBR(booking.date)} · {formatSlotListPT(booking.reservedSlots)}
                  </dd>
                  <dd className="text-xs text-slate-500">
                    {formatDateLongBR(booking.date)} ({booking.slotsCount}{' '}
                    {booking.slotsCount === 1 ? 'horário' : 'horários'})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Serviço e Equipamentos
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {booking.service} · {booking.equipmentCount}{' '}
                    {booking.equipmentCount === 1 ? 'equipamento' : 'equipamentos'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Endereço</dt>
                  <dd className="mt-0.5 text-sm text-slate-800">
                    {booking.customerAddress}
                  </dd>
                </div>
              </dl>

              {booking.status !== 'cancelled' ? (
                <div className="mt-6 space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={buildCustomerGoogleCalendarUrl(booking)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 whitespace-nowrap transition-colors hover:bg-blue-100"
                    >
                      <CalendarPlus className="h-4 w-4 shrink-0" />
                      <span>Adicionar ao Google Agenda</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => downloadBookingIcsFile(booking)}
                      className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4 shrink-0" />
                      <span>Salvar arquivo (.ics)</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-500">
                      Ao confirmar, todos os horários desta reserva ficarão disponíveis para outros clientes.
                    </p>
                    <button
                      type="button"
                      disabled={cancellingCode === booking.code}
                      onClick={() => handleCancelReservation(booking)}
                      className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-red-700 disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {cancellingCode === booking.code
                          ? 'Cancelando...'
                          : 'Confirmar Cancelamento'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                !cancelledSuccess && (
                  <p className="mt-5 text-sm font-medium text-slate-600">
                    Esta reserva já está cancelada e o horário já foi liberado.
                  </p>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
