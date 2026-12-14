import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  CalendarX2,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { formatDateBR, formatSlotListPT, getTodaySaoPauloStr } from '../lib/constants';
import {
  initGoogleCalendarAuth,
  signInWithGoogleCalendar,
  signOutGoogleCalendar,
} from '../lib/googleCalendar';
import type {
  AdminAuthStatus,
  AdminDashboardResponse,
  BookingRecord,
  BookingStatus,
  DayAvailabilityResponse,
  GoogleCalendarSummary,
} from '../types/booking';

interface AdminPanelProps {
  onBackHome: () => void;
}

type AdminTab = 'bookings' | 'blocks' | 'settings';
type PeriodFilter = 'day' | 'week' | 'month' | 'all';

type CalendarConfirmModalState =
  | { kind: 'confirm_booking'; booking: BookingRecord }
  | { kind: 'cancel_booking'; booking: BookingRecord }
  | { kind: 'delete_booking'; booking: BookingRecord }
  | {
      kind: 'sync_single';
      booking: BookingRecord;
      action: 'upsert' | 'remove';
    }
  | {
      kind: 'sync_batch';
      toUpsert: BookingRecord[];
      toRemove: BookingRecord[];
    };

export function AdminPanel({ onBackHome }: AdminPanelProps) {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [refDate, setRefDate] = useState<string>(() => getTodaySaoPauloStr());
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  // Availability & Block state
  const [blockDate, setBlockDate] = useState<string>(() => getTodaySaoPauloStr());
  const [blockScope, setBlockScope] = useState<'day' | 'slot'>('slot');
  const [blockTimeSlot, setBlockTimeSlot] = useState<string>('08:00');
  const [blockReason, setBlockReason] = useState('');
  const [dayPreview, setDayPreview] = useState<DayAvailabilityResponse | null>(null);
  const [dayPreviewLoading, setDayPreviewLoading] = useState(false);

  // Settings state
  const [startHour, setStartHour] = useState('08:00');
  const [endHour, setEndHour] = useState('17:00');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(60);
  const [slotIntervalMinutes, setSlotIntervalMinutes] = useState(60);
  const [maxAdvanceDays, setMaxAdvanceDays] = useState(60);
  const [savingSettings, setSavingSettings] = useState(false);

  // Google Calendar state (token mantido apenas em memória)
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [googleConnecting, setGoogleConnecting] = useState(false);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarSummary[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>('primary');
  const [loadingCalendars, setLoadingCalendars] = useState(false);
  const [pullingGoogle, setPullingGoogle] = useState(false);
  const [confirmModal, setConfirmModal] = useState<CalendarConfirmModalState | null>(
    null
  );
  const [modalProcessing, setModalProcessing] = useState(false);

  const loadAuthStatus = useCallback(async (token: string | null) => {
    setAuthLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/admin/auth-status', { headers });
      const data = (await res.json()) as AdminAuthStatus;
      setAuthStatus(data);
      if (!data.authenticated && token) {
        setAuthToken(null);
      }
    } catch {
      setAuthError('Não foi possível verificar o estado da autenticação.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus(authToken);
  }, [loadAuthStatus, authToken]);

  const fetchDashboard = useCallback(async () => {
    if (!authToken) return;
    setDashLoading(true);
    setDashError(null);
    try {
      const params = new URLSearchParams({
        period,
        date: refDate,
        status: statusFilter,
        search: searchTerm.trim(),
      });
      const res = await fetch(`/api/admin/dashboard?${params.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken(null);
        setAuthError('Sessão expirada. Faça login novamente.');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Erro ao carregar agendamentos.');
        return;
      }
      const typed = data as AdminDashboardResponse;
      setDashboard(typed);
      setStartHour(typed.settings.startHour);
      setEndHour(typed.settings.endHour);
      setSlotDurationMinutes(typed.settings.slotDurationMinutes);
      setSlotIntervalMinutes(typed.settings.slotIntervalMinutes);
      setMaxAdvanceDays(typed.settings.maxAdvanceDays);
    } catch {
      setDashError('Erro de conexão ao carregar dados do painel.');
    } finally {
      setDashLoading(false);
    }
  }, [authToken, period, refDate, statusFilter, searchTerm]);

  const fetchDayPreview = useCallback(async (dateStr: string) => {
    if (!dateStr) return;
    setDayPreviewLoading(true);
    try {
      const res = await fetch(`/api/availability?date=${encodeURIComponent(dateStr)}`);
      if (res.ok) {
        const data = (await res.json()) as DayAvailabilityResponse;
        setDayPreview(data);
        if (data.slots.length > 0 && !data.slots.some((s) => s.time === blockTimeSlot)) {
          setBlockTimeSlot(data.slots[0].time);
        }
      }
    } catch {
      // Silencioso; o usuário pode atualizar manualmente
    } finally {
      setDayPreviewLoading(false);
    }
  }, [blockTimeSlot]);

  useEffect(() => {
    if (authToken && authStatus?.authenticated) {
      fetchDashboard();
    }
  }, [authToken, authStatus?.authenticated, fetchDashboard]);

  useEffect(() => {
    if (authToken && authStatus?.authenticated && activeTab === 'blocks') {
      fetchDayPreview(blockDate);
    }
  }, [authToken, authStatus?.authenticated, activeTab, blockDate, fetchDayPreview]);

  useEffect(() => {
    const unsubscribe = initGoogleCalendarAuth(
      (user, token) => {
        setGoogleToken(token);
        setGoogleUserEmail(user.email || user.displayName || 'Conta Google conectada');
      },
      () => {
        setGoogleToken(null);
        setGoogleUserEmail(null);
        setGoogleCalendars([]);
      }
    );
    return () => unsubscribe();
  }, []);

  const showToast = useCallback((msg: string) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 4500);
  }, []);

  const pullGoogleBusySlots = useCallback(
    async (
      adminJwt: string,
      gToken: string,
      calId: string,
      calLabel: string,
      silent = false
    ): Promise<boolean> => {
      if (!silent) {
        setPullingGoogle(true);
      }
      try {
        const res = await fetch('/api/admin/calendar/pull', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminJwt}`,
            'X-Google-Access-Token': gToken,
          },
          body: JSON.stringify({
            calendarId: calId,
            calendarLabel: calLabel,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 && data.code === 'GOOGLE_AUTH_EXPIRED') {
          setGoogleToken(null);
          setGoogleUserEmail(null);
          setGoogleCalendars([]);
          if (!silent) {
            setDashError(
              data.error || 'Sessão do Google Agenda expirou. Reconecte sua conta.'
            );
          }
          return false;
        }
        if (!res.ok) {
          if (!silent) {
            setDashError(
              data.error || 'Não foi possível importar os compromissos do Google Agenda.'
            );
          }
          return false;
        }

        await fetchDashboard();
        if (activeTab === 'blocks') {
          await fetchDayPreview(blockDate);
        }
        if (!silent) {
          const count = data.syncState?.importedEventsCount ?? 0;
          showToast(
            count > 0
              ? `Google Agenda sincronizado: ${count} compromisso(s) bloqueando horários no site.`
              : 'Google Agenda sincronizado. Nenhum conflito encontrado na agenda.'
          );
        }
        return true;
      } catch {
        if (!silent) {
          setDashError('Erro de conexão ao importar compromissos do Google Agenda.');
        }
        return false;
      } finally {
        if (!silent) {
          setPullingGoogle(false);
        }
      }
    },
    [activeTab, blockDate, fetchDashboard, fetchDayPreview, showToast]
  );

  const loadGoogleCalendars = useCallback(
    async (
      adminJwt: string,
      gToken: string
    ): Promise<{ calendarId: string; calendarLabel: string }> => {
      setLoadingCalendars(true);
      try {
        const res = await fetch('/api/admin/calendar/calendars', {
          headers: {
            Authorization: `Bearer ${adminJwt}`,
            'X-Google-Access-Token': gToken,
          },
        });
        const data = await res.json();
        if (res.status === 401 && data.code === 'GOOGLE_AUTH_EXPIRED') {
          setGoogleToken(null);
          setGoogleUserEmail(null);
          setGoogleCalendars([]);
          setDashError(data.error || 'Sessão do Google Agenda expirou. Conecte novamente.');
          return { calendarId: 'primary', calendarLabel: 'Agenda Principal' };
        }
        if (res.ok && Array.isArray(data.calendars)) {
          const list = data.calendars as GoogleCalendarSummary[];
          setGoogleCalendars(list);
          if (list.length > 0) {
            const chosen =
              list.find((c) => c.id === selectedCalendarId) ||
              list.find((c) => c.primary) ||
              list[0];
            setSelectedCalendarId(chosen.id);
            return {
              calendarId: chosen.id,
              calendarLabel: chosen.primary
                ? `${chosen.summary} (Principal)`
                : chosen.summary,
            };
          }
        }
      } catch {
        // Mantém 'primary' como padrão se falhar a listagem
      } finally {
        setLoadingCalendars(false);
      }
      return { calendarId: 'primary', calendarLabel: 'Agenda Principal' };
    },
    [selectedCalendarId]
  );

  const handleConnectGoogle = async () => {
    if (!authToken) return;
    setGoogleConnecting(true);
    setDashError(null);
    try {
      const result = await signInWithGoogleCalendar();
      setGoogleToken(result.accessToken);
      setGoogleUserEmail(
        result.user.email || result.user.displayName || 'Conta Google conectada'
      );
      const chosenCal = await loadGoogleCalendars(authToken, result.accessToken);
      await pullGoogleBusySlots(
        authToken,
        result.accessToken,
        chosenCal.calendarId,
        chosenCal.calendarLabel,
        false
      );

      const list = dashboard?.bookings ?? [];
      const toUpsert = list.filter(
        (b) => b.status !== 'cancelled' && b.googleSyncStatus !== 'synced'
      );
      const toRemove = list.filter(
        (b) =>
          b.status === 'cancelled' &&
          b.googleSyncStatus === 'needs_removal' &&
          Boolean(b.googleEventId)
      );
      if (toUpsert.length > 0 || toRemove.length > 0) {
        setConfirmModal({
          kind: 'sync_batch',
          toUpsert,
          toRemove,
        });
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Login com o Google cancelado antes da conclusão.'
          : 'Não foi possível conectar ao Google Agenda. Tente novamente.';
      setDashError(message);
    } finally {
      setGoogleConnecting(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      await signOutGoogleCalendar();
    } catch {
      // Ignora erro ao desconectar
    }
    setGoogleToken(null);
    setGoogleUserEmail(null);
    setGoogleCalendars([]);
    showToast('Conta Google desconectada deste painel.');
  };

  const handleClearGoogleBusySlots = async () => {
    if (!authToken) return;
    setDashError(null);
    try {
      const res = await fetch('/api/admin/calendar/busy', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDashError(
          data.error || 'Não foi possível limpar os horários importados.'
        );
        return;
      }
      showToast('Horários importados do Google Agenda removidos do site.');
      await fetchDashboard();
      if (activeTab === 'blocks') {
        await fetchDayPreview(blockDate);
      }
    } catch {
      setDashError('Erro de conexão ao limpar horários importados.');
    }
  };

  const selectedCalendarLabel = useMemo(() => {
    const found = googleCalendars.find((c) => c.id === selectedCalendarId);
    if (!found) return 'Agenda Principal';
    return found.primary ? `${found.summary} (Principal)` : found.summary;
  }, [googleCalendars, selectedCalendarId]);

  useEffect(() => {
    if (!authToken || !googleToken) return;
    const interval = setInterval(() => {
      pullGoogleBusySlots(
        authToken,
        googleToken,
        selectedCalendarId,
        selectedCalendarLabel,
        true
      );
    }, 60000);
    return () => clearInterval(interval);
  }, [
    authToken,
    googleToken,
    selectedCalendarId,
    selectedCalendarLabel,
    pullGoogleBusySlots,
  ]);

  const pendingSyncItems = useMemo(() => {
    const list = dashboard?.bookings ?? [];
    const toUpsert = list.filter(
      (b) =>
        b.status !== 'cancelled' &&
        (b.googleSyncStatus !== 'synced' ||
          (b.googleCalendarId && b.googleCalendarId !== selectedCalendarId))
    );
    const toRemove = list.filter(
      (b) =>
        b.status === 'cancelled' &&
        b.googleSyncStatus === 'needs_removal' &&
        Boolean(b.googleEventId)
    );
    return { toUpsert, toRemove, total: toUpsert.length + toRemove.length };
  }, [dashboard, selectedCalendarId]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (usernameInput.trim().length < 3) {
      setAuthError('O nome de usuário deve ter pelo menos 3 caracteres.');
      return;
    }
    if (passwordInput.length < 6) {
      setAuthError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('As senhas informadas não coincidem.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Não foi possível criar o acesso administrativo.');
        return;
      }
      setAuthToken(data.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch {
      setAuthError('Erro de conexão ao configurar administrador.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!usernameInput.trim() || !passwordInput) {
      setAuthError('Preencha usuário e senha.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Credenciais inválidas.');
        return;
      }
      setAuthToken(data.token);
      setPasswordInput('');
    } catch {
      setAuthError('Erro de conexão ao fazer login.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignora erro de rede ao sair
      }
    }
    setAuthToken(null);
    setDashboard(null);
  };

  const callCalendarSync = async (
    bookingId: number,
    action: 'upsert' | 'remove'
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!authToken || !googleToken) {
      return { ok: false, error: 'Google Agenda não conectado.' };
    }
    const res = await fetch(`/api/admin/bookings/${bookingId}/calendar-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        'X-Google-Access-Token': googleToken,
      },
      body: JSON.stringify({
        calendarId: selectedCalendarId,
        action,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.code === 'GOOGLE_AUTH_EXPIRED') {
      setGoogleToken(null);
      setGoogleUserEmail(null);
      setGoogleCalendars([]);
      return {
        ok: false,
        error: data.error || 'Sessão do Google Agenda expirou. Reconecte sua conta.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || 'Falha ao sincronizar com o Google Agenda.',
      };
    }
    return { ok: true };
  };

  const handleStatusChange = async (
    id: number,
    status: BookingStatus,
    syncActionAfter?: 'upsert' | 'remove'
  ) => {
    if (!authToken) return;
    setDashError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Erro ao alterar status.');
        return;
      }

      if (syncActionAfter && googleToken) {
        const syncRes = await callCalendarSync(id, syncActionAfter);
        if (!syncRes.ok) {
          setDashError(
            `Status atualizado no site, mas houve erro no Google Agenda: ${syncRes.error}`
          );
          await fetchDashboard();
          return;
        }
        showToast(
          status === 'confirmed'
            ? 'Agendamento confirmado e sincronizado no Google Agenda.'
            : 'Agendamento cancelado, horários liberados e evento removido do Google Agenda.'
        );
      } else {
        showToast(
          status === 'confirmed'
            ? googleToken
              ? 'Agendamento confirmado com sucesso.'
              : 'Agendamento confirmado no sistema. Conecte o Google Agenda para sincronizar com o celular.'
            : status === 'cancelled'
              ? 'Agendamento cancelado e horários liberados.'
              : 'Status atualizado para pendente.'
        );
      }
      await fetchDashboard();
    } catch {
      setDashError('Erro de conexão ao atualizar agendamento.');
    }
  };

  const handleDeleteBooking = async (id: number, removeFromGoogle = false) => {
    if (!authToken) return;
    setDashError(null);
    try {
      if (removeFromGoogle && googleToken) {
        const syncRes = await callCalendarSync(id, 'remove');
        if (!syncRes.ok) {
          setDashError(
            `Não foi possível remover o evento do Google Agenda: ${syncRes.error}`
          );
          return;
        }
      }

      const res = await fetch(`/api/admin/bookings/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Erro ao excluir agendamento.');
        return;
      }
      setPendingDeleteId(null);
      showToast(
        removeFromGoogle
          ? 'Registro excluído e evento removido do Google Agenda.'
          : 'Registro excluído permanentemente.'
      );
      await fetchDashboard();
    } catch {
      setDashError('Erro de conexão ao excluir registro.');
    }
  };

  const handleConfirmClick = (booking: BookingRecord) => {
    if (googleToken) {
      setConfirmModal({ kind: 'confirm_booking', booking });
    } else {
      handleStatusChange(booking.id, 'confirmed');
    }
  };

  const handleCancelClick = (booking: BookingRecord) => {
    if (googleToken && booking.googleEventId) {
      setConfirmModal({ kind: 'cancel_booking', booking });
    } else {
      handleStatusChange(booking.id, 'cancelled');
    }
  };

  const handleDeleteClick = (booking: BookingRecord) => {
    if (googleToken && booking.googleEventId) {
      setConfirmModal({ kind: 'delete_booking', booking });
    } else {
      setPendingDeleteId(booking.id);
    }
  };

  const executeConfirmedModal = async () => {
    if (!confirmModal || !authToken) return;
    setModalProcessing(true);
    setDashError(null);
    try {
      if (confirmModal.kind === 'confirm_booking') {
        await handleStatusChange(confirmModal.booking.id, 'confirmed', 'upsert');
      } else if (confirmModal.kind === 'cancel_booking') {
        await handleStatusChange(confirmModal.booking.id, 'cancelled', 'remove');
      } else if (confirmModal.kind === 'delete_booking') {
        await handleDeleteBooking(confirmModal.booking.id, true);
      } else if (confirmModal.kind === 'sync_single') {
        const res = await callCalendarSync(
          confirmModal.booking.id,
          confirmModal.action
        );
        if (!res.ok) {
          setDashError(res.error || 'Falha na sincronização com Google Agenda.');
        } else {
          showToast(
            confirmModal.action === 'upsert'
              ? 'Evento sincronizado no Google Agenda.'
              : 'Evento removido do Google Agenda.'
          );
        }
        await fetchDashboard();
      } else if (confirmModal.kind === 'sync_batch') {
        let successCount = 0;
        let failCount = 0;
        for (const item of confirmModal.toUpsert) {
          const r = await callCalendarSync(item.id, 'upsert');
          if (r.ok) successCount++;
          else failCount++;
        }
        for (const item of confirmModal.toRemove) {
          const r = await callCalendarSync(item.id, 'remove');
          if (r.ok) successCount++;
          else failCount++;
        }
        await fetchDashboard();
        if (failCount > 0) {
          setDashError(
            `${successCount} sincronizado(s), ${failCount} falhou(aram). Verifique a conexão Google e tente novamente.`
          );
        } else {
          showToast(
            `${successCount} agendamento(s) sincronizado(s) com o Google Agenda.`
          );
        }
      }
      setConfirmModal(null);
    } finally {
      setModalProcessing(false);
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setDashError(null);
    try {
      const res = await fetch('/api/admin/blocks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          date: blockDate,
          timeSlot: blockScope === 'day' ? null : blockTimeSlot,
          reason: blockReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Não foi possível criar o bloqueio.');
        return;
      }
      setBlockReason('');
      showToast('Bloqueio registrado na agenda.');
      await fetchDashboard();
      await fetchDayPreview(blockDate);
    } catch {
      setDashError('Erro de conexão ao bloquear horário.');
    }
  };

  const handleDeleteBlock = async (id: number) => {
    if (!authToken) return;
    setDashError(null);
    try {
      const res = await fetch(`/api/admin/blocks/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Erro ao liberar bloqueio.');
        return;
      }
      showToast('Horário liberado com sucesso.');
      await fetchDashboard();
      await fetchDayPreview(blockDate);
    } catch {
      setDashError('Erro de conexão ao liberar horário.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSavingSettings(true);
    setDashError(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          startHour,
          endHour,
          slotDurationMinutes: Number(slotDurationMinutes),
          slotIntervalMinutes: Number(slotIntervalMinutes),
          maxAdvanceDays: Number(maxAdvanceDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDashError(data.error || 'Erro ao salvar configurações.');
        return;
      }
      showToast('Configurações do calendário atualizadas.');
      await fetchDashboard();
    } catch {
      setDashError('Erro de conexão ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  };

  if (authLoading) {
    return (
      <main className="min-h-[calc(100vh-10rem)] bg-slate-50 py-16">
        <div className="mx-auto max-w-md px-4 text-center text-sm text-slate-600">
          Carregando painel administrativo...
        </div>
      </main>
    );
  }

  // --- Tela de Configuração Inicial ou Login ---
  if (!authStatus?.authenticated || !authToken) {
    const needsSetup = authStatus && !authStatus.configured;

    return (
      <main className="min-h-[calc(100vh-10rem)] bg-slate-50 py-12 sm:py-16">
        <div className="mx-auto max-w-md px-4">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar para o site</span>
          </button>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              {needsSetup ? (
                <Shield className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>

            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-950">
              {needsSetup
                ? 'Configurar Acesso Administrativo'
                : 'Painel Administrativo'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {needsSetup
                ? 'Primeiro acesso detectado. Defina o usuário e a senha do administrador para proteger a gestão de agendamentos.'
                : 'Entre com suas credenciais para gerenciar agendamentos, clientes, bloqueios e horários.'}
            </p>

            <form
              onSubmit={needsSetup ? handleSetupSubmit : handleLoginSubmit}
              className="mt-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="admin-user"
                  className="block text-sm font-medium text-slate-800"
                >
                  Usuário
                </label>
                <input
                  id="admin-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Ex: admin"
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-pass"
                  className="block text-sm font-medium text-slate-800"
                >
                  Senha
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={needsSetup ? 'Mínimo 6 caracteres' : 'Sua senha'}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {needsSetup && (
                <div>
                  <label
                    htmlFor="admin-pass-confirm"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Confirmar Senha
                  </label>
                  <input
                    id="admin-pass-confirm"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Repita a senha"
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                {authSubmitting
                  ? 'Validando...'
                  : needsSetup
                    ? 'Criar Acesso e Entrar'
                    : 'Entrar no Painel'}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const indicators = dashboard?.indicators ?? {
    total: 0,
    confirmed: 0,
    pending: 0,
    cancelled: 0,
    upcoming: 0,
  };

  const statusBadge = (status: BookingRecord['status']) => {
    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Confirmado
        </span>
      );
    }
    if (status === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
          <XCircle className="h-3.5 w-3.5" />
          Cancelado
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
        <Clock className="h-3.5 w-3.5" />
        Pendente
      </span>
    );
  };

  return (
    <main className="min-h-[calc(100vh-10rem)] bg-slate-50 py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Cabeçalho do Painel */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Painel Administrativo</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-800">
                {authStatus.username}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Gestão de Agendamentos e Agenda
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                fetchDashboard();
                if (authToken && googleToken) {
                  pullGoogleBusySlots(
                    authToken,
                    googleToken,
                    selectedCalendarId,
                    selectedCalendarLabel,
                    true
                  );
                }
              }}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
            >
              <span>Ver Site</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* 5 Indicadores */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Total de agendamentos</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
              {indicators.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Confirmados</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {indicators.confirmed}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Pendentes</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {indicators.pending}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Cancelados</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-red-700 tabular-nums">
              {indicators.cancelled}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-blue-200 bg-blue-50/50 p-4 sm:col-span-1">
            <p className="text-xs font-medium text-blue-900">Próximos atendimentos</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-blue-700 tabular-nums">
              {indicators.upcoming}
            </p>
          </div>
        </div>

        {/* Módulo de Sincronização com Google Agenda */}
        <section
          aria-label="Sincronização com Google Agenda"
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700">
                <CalendarCheck2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h2 className="font-display text-base font-bold text-slate-950">
                    Sincronização com Google Agenda
                  </h2>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      googleToken ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {googleToken
                      ? `Conectado (${googleUserEmail})`
                      : 'Desconectado'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  {googleToken
                    ? 'Sincronização em duas vias ativa: compromissos do seu Google Agenda bloqueiam automaticamente os horários no site, e os agendamentos do site podem ser enviados para o celular.'
                    : 'Conecte sua conta Google para importar compromissos ocupados para o site (bloqueando horários conflitantes) e enviar os agendamentos do site para o celular.'}
                </p>
                {dashboard?.googleSyncState?.lastPulledAt && (
                  <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                    Última importação ({dashboard.googleSyncState.calendarLabel}):{' '}
                    {new Date(dashboard.googleSyncState.lastPulledAt).toLocaleString(
                      'pt-BR',
                      {
                        timeZone: 'America/Sao_Paulo',
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      }
                    )}{' '}
                    · {dashboard.googleSyncState.importedEventsCount}{' '}
                    {dashboard.googleSyncState.importedEventsCount === 1
                      ? 'compromisso bloqueando horários'
                      : 'compromissos bloqueando horários'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!googleToken ? (
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  disabled={googleConnecting}
                  className="inline-flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  <svg
                    className="h-4 w-4 shrink-0"
                    viewBox="0 0 48 48"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span className="whitespace-nowrap">
                    {googleConnecting
                      ? 'Conectando...'
                      : 'Conectar Google Agenda'}
                  </span>
                </button>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="google-cal-select"
                      className="text-xs font-medium text-slate-600 whitespace-nowrap"
                    >
                      Agenda:
                    </label>
                    <select
                      id="google-cal-select"
                      value={selectedCalendarId}
                      disabled={loadingCalendars}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedCalendarId(nextId);
                        const found = googleCalendars.find((c) => c.id === nextId);
                        const nextLabel = found
                          ? found.primary
                            ? `${found.summary} (Principal)`
                            : found.summary
                          : 'Agenda Principal';
                        if (authToken && googleToken) {
                          pullGoogleBusySlots(
                            authToken,
                            googleToken,
                            nextId,
                            nextLabel,
                            false
                          );
                        }
                      }}
                      className="h-9 max-w-[230px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {googleCalendars.length === 0 ? (
                        <option value="primary">Agenda Principal</option>
                      ) : (
                        googleCalendars.map((cal) => (
                          <option key={cal.id} value={cal.id}>
                            {cal.primary ? `${cal.summary} (Principal)` : cal.summary}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={pullingGoogle}
                    onClick={() => {
                      if (authToken && googleToken) {
                        pullGoogleBusySlots(
                          authToken,
                          googleToken,
                          selectedCalendarId,
                          selectedCalendarLabel,
                          false
                        );
                      }
                    }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 whitespace-nowrap transition-colors hover:bg-blue-100 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${pullingGoogle ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {pullingGoogle ? 'Importando...' : 'Importar do Google'}
                    </span>
                  </button>

                  {pendingSyncItems.total > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmModal({
                          kind: 'sync_batch',
                          toUpsert: pendingSyncItems.toUpsert,
                          toRemove: pendingSyncItems.toRemove,
                        })
                      }
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-800"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>
                        Enviar p/ Google ({pendingSyncItems.total})
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50"
                  >
                    <span>Desconectar Google</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Feedback / Alertas */}
        {actionSuccess && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{actionSuccess}</span>
          </div>
        )}
        {dashError && (
          <div
            role="alert"
            className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{dashError}</span>
          </div>
        )}

        {/* Abas do Painel */}
        <div className="mt-6 flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'bookings'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            <Calendar className="h-4 w-4" />
            <span>Agendamentos e Histórico</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('blocks')}
            className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'blocks'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>Bloqueios e Horários</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'settings'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Configurações do Calendário</span>
          </button>
        </div>

        {/* ABA 1: AGENDAMENTOS */}
        {activeTab === 'bookings' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            {/* Barra de Filtros */}
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['day', 'Dia'],
                      ['week', 'Semana'],
                      ['month', 'Mês'],
                      ['all', 'Histórico'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPeriod(val)}
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        period === val
                          ? 'bg-white text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {period !== 'all' && (
                  <input
                    type="date"
                    value={refDate}
                    onChange={(e) => setRefDate(e.target.value)}
                    aria-label="Data de referência"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                )}

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | BookingStatus)
                  }
                  aria-label="Filtrar por status"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">Todos os status</option>
                  <option value="pending">Pendentes</option>
                  <option value="confirmed">Confirmados</option>
                  <option value="cancelled">Cancelados</option>
                </select>
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Pesquisar nome, telefone ou código..."
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Lista de Agendamentos */}
            {dashLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Carregando agendamentos...
              </div>
            ) : !dashboard || dashboard.bookings.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Nenhum agendamento encontrado para os filtros atuais.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Altere o período, status ou termo de busca para visualizar outros
                  registros.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-200">
                {dashboard.bookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-mono text-xs font-bold text-blue-700 tabular-nums">
                          {b.code}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono text-sm font-semibold text-slate-950 tabular-nums">
                          {formatDateBR(b.date)} · {formatSlotListPT(b.reservedSlots)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                          {b.equipmentCount}{' '}
                          {b.equipmentCount === 1 ? 'equipamento' : 'equipamentos'} (
                          {b.slotsCount}{' '}
                          {b.slotsCount === 1 ? 'horário' : 'horários'})
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        {statusBadge(b.status)}
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        {b.googleSyncStatus === 'synced' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            <span>Sincronizado no Google Agenda</span>
                          </span>
                        ) : b.googleSyncStatus === 'needs_removal' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <CalendarX2 className="h-3.5 w-3.5" />
                            <span>Remoção pendente no Google Agenda</span>
                          </span>
                        ) : b.googleSyncStatus === 'error' ? (
                          <span
                            title={b.googleSyncError || undefined}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-700"
                          >
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>Erro ao sincronizar Agenda</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Agenda não sincronizada
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <p className="text-base font-semibold text-slate-950">
                          {b.customerName}
                        </p>
                        <span className="font-mono text-xs text-slate-600 tabular-nums">
                          {b.customerPhone}
                        </span>
                      </div>

                      <p className="text-sm text-slate-600">
                        <span className="font-medium text-slate-800">Endereço:</span>{' '}
                        {b.customerAddress}
                      </p>
                      <p className="text-sm text-slate-600">
                        <span className="font-medium text-slate-800">
                          Horários ocupados:
                        </span>{' '}
                        <span className="font-mono text-xs font-semibold text-blue-800 tabular-nums">
                          {b.reservedSlots.join(', ')}
                        </span>
                        {b.notes && (
                          <>
                            {' '}
                            <span aria-hidden="true">·</span>{' '}
                            <span className="font-medium text-slate-800">Obs:</span>{' '}
                            {b.notes}
                          </>
                        )}
                      </p>
                    </div>

                    {/* Ações do Administrador */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {b.status !== 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => handleConfirmClick(b)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Confirmar</span>
                        </button>
                      )}

                      {googleToken &&
                        b.status !== 'cancelled' &&
                        b.googleSyncStatus !== 'synced' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmModal({
                                kind: 'sync_single',
                                booking: b,
                                action: 'upsert',
                              })
                            }
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 whitespace-nowrap transition-colors hover:bg-blue-100"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Enviar p/ Agenda</span>
                          </button>
                        )}

                      {googleToken &&
                        b.status === 'cancelled' &&
                        b.googleSyncStatus === 'needs_removal' &&
                        b.googleEventId && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmModal({
                                kind: 'sync_single',
                                booking: b,
                                action: 'remove',
                              })
                            }
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 whitespace-nowrap transition-colors hover:bg-amber-100"
                          >
                            <CalendarX2 className="h-3.5 w-3.5" />
                            <span>Remover da Agenda</span>
                          </button>
                        )}

                      {b.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => handleCancelClick(b)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-xs font-semibold text-amber-800 whitespace-nowrap transition-colors hover:bg-amber-100"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Cancelar</span>
                        </button>
                      )}

                      {pendingDeleteId === b.id ? (
                        <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                          <span className="text-xs font-medium text-red-800">
                            Excluir?
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteBooking(b.id, false)}
                            className="cursor-pointer rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            Sim
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="cursor-pointer rounded bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(b)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Excluir</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ABA 2: BLOQUEIOS E DISPONIBILIDADE */}
        {activeTab === 'blocks' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Formulário de bloqueio + visualização do dia */}
            <div className="space-y-6 lg:col-span-6">
              <form
                onSubmit={handleCreateBlock}
                className="rounded-2xl border border-slate-200 bg-white p-6"
              >
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Bloquear Data ou Horário
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Bloqueie um dia inteiro ou um horário específico para impedir novos
                  agendamentos.
                </p>

                <div className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="block-date"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Data
                    </label>
                    <input
                      id="block-date"
                      type="date"
                      required
                      value={blockDate}
                      onChange={(e) => setBlockDate(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <span className="block text-sm font-medium text-slate-800">
                      Tipo de bloqueio
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBlockScope('slot')}
                        className={`h-10 cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${
                          blockScope === 'slot'
                            ? 'border-blue-700 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        Horário específico
                      </button>
                      <button
                        type="button"
                        onClick={() => setBlockScope('day')}
                        className={`h-10 cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${
                          blockScope === 'day'
                            ? 'border-blue-700 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        Dia inteiro
                      </button>
                    </div>
                  </div>

                  {blockScope === 'slot' && (
                    <div>
                      <label
                        htmlFor="block-time"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Horário
                      </label>
                      <select
                        id="block-time"
                        value={blockTimeSlot}
                        onChange={(e) => setBlockTimeSlot(e.target.value)}
                        className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                      >
                        {(dayPreview?.slots.length
                          ? dayPreview.slots.map((s) => s.time)
                          : [
                              '08:00',
                              '09:00',
                              '10:00',
                              '11:00',
                              '12:00',
                              '13:00',
                              '14:00',
                              '15:00',
                              '16:00',
                            ]
                        ).map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="block-reason"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Motivo (opcional)
                    </label>
                    <input
                      id="block-reason"
                      type="text"
                      maxLength={160}
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="Ex: Feriado, atendimento externo, manutenção interna"
                      className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
                  >
                    <Lock className="h-4 w-4" />
                    <span>Bloquear na Agenda</span>
                  </button>
                </div>
              </form>

              {/* Visualizador de horários disponíveis na data */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Horários disponíveis em {formatDateBR(blockDate)}
                  </h3>
                </div>

                {dayPreviewLoading ? (
                  <p className="mt-4 text-sm text-slate-500">Consultando horários...</p>
                ) : dayPreview?.isWeekend ? (
                  <p className="mt-4 text-sm text-slate-600">
                    Final de semana (sem atendimento).
                  </p>
                ) : dayPreview?.isDayBlocked ? (
                  <p className="mt-4 text-sm text-red-700 font-medium">
                    Dia inteiro bloqueado.
                  </p>
                ) : dayPreview && dayPreview.slots.length > 0 ? (
                  <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {dayPreview.slots.map((s) => (
                      <div
                        key={s.time}
                        className={`rounded-lg border px-2 py-2 text-center font-mono text-xs tabular-nums ${
                          s.available
                            ? 'border-emerald-200 bg-emerald-50 font-semibold text-emerald-800'
                            : 'border-slate-200 bg-slate-100 text-slate-500'
                        }`}
                      >
                        <div>{s.time}</div>
                        <div className="font-sans text-[10px] font-medium">
                          {s.available
                            ? 'Livre'
                            : s.reason === 'booked'
                              ? 'Reservado'
                              : s.reason === 'blocked'
                                ? 'Bloqueado'
                                : 'Passado'}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">
                    Sem horários disponíveis para esta data.
                  </p>
                )}
              </div>
            </div>

            {/* Lista de Bloqueios Ativos + Eventos Importados do Google */}
            <div className="space-y-6 lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Bloqueios Ativos
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Libere datas ou horários bloqueados manualmente a qualquer momento.
                </p>

                {!dashboard || dashboard.blocks.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Nenhum bloqueio manual ativo no momento.
                  </div>
                ) : (
                  <div className="mt-5 divide-y divide-slate-200">
                    {dashboard.blocks.map((blk) => (
                      <div
                        key={blk.id}
                        className="flex items-center justify-between gap-4 py-4"
                      >
                        <div>
                          <p className="font-mono text-sm font-semibold text-slate-950 tabular-nums">
                            {formatDateBR(blk.date)}{' '}
                            <span className="font-sans font-medium text-blue-700">
                              {blk.timeSlot ? `às ${blk.timeSlot}` : '· Dia inteiro'}
                            </span>
                          </p>
                          {blk.reason && (
                            <p className="mt-0.5 text-xs text-slate-600">{blk.reason}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteBlock(blk.id)}
                          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Liberar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950">
                      Compromissos do Google Agenda
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Horários marcados na sua agenda pessoal que aparecem como ocupados no site.
                    </p>
                  </div>

                  {dashboard && dashboard.googleBusyEvents.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearGoogleBusySlots}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Limpar importados</span>
                    </button>
                  )}
                </div>

                {!dashboard || dashboard.googleBusyEvents.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500">
                    Nenhum compromisso externo importado do Google Agenda no momento.
                  </div>
                ) : (
                  <div className="mt-4 max-h-72 divide-y divide-slate-200 overflow-y-auto">
                    {dashboard.googleBusyEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {ev.summary || 'Compromisso Google Agenda'}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                            {formatDateBR(ev.date)} ·{' '}
                            {ev.startMinutes === 0 && ev.endMinutes >= 1440
                              ? 'Dia inteiro'
                              : `${ev.startTime} às ${ev.endTime}`}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-blue-700">
                          Ocupando site
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ABA 3: CONFIGURAÇÕES DO CALENDÁRIO */}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="mt-6 max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
              <Settings className="h-5 w-5 text-blue-700" />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Configurações do Calendário
                </h2>
                <p className="text-xs text-slate-600">
                  Defina a janela de atendimento (08:00 às 17:00), duração e intervalos
                  entre horários.
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cfg-start"
                  className="block text-sm font-medium text-slate-800"
                >
                  Início do atendimento (mín. 08:00)
                </label>
                <input
                  id="cfg-start"
                  type="time"
                  min="08:00"
                  max="16:00"
                  required
                  value={startHour}
                  onChange={(e) => setStartHour(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-end"
                  className="block text-sm font-medium text-slate-800"
                >
                  Término do atendimento (máx. 17:00)
                </label>
                <input
                  id="cfg-end"
                  type="time"
                  min="09:00"
                  max="17:00"
                  required
                  value={endHour}
                  onChange={(e) => setEndHour(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-duration"
                  className="block text-sm font-medium text-slate-800"
                >
                  Duração do atendimento
                </label>
                <select
                  id="cfg-duration"
                  value={slotDurationMinutes}
                  onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                >
                  <option value={30}>30 minutos</option>
                  <option value={45}>45 minutos</option>
                  <option value={60}>60 minutos (1 hora)</option>
                  <option value={90}>90 minutos (1h30)</option>
                  <option value={120}>120 minutos (2 horas)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cfg-interval"
                  className="block text-sm font-medium text-slate-800"
                >
                  Intervalo entre horários
                </label>
                <select
                  id="cfg-interval"
                  value={slotIntervalMinutes}
                  onChange={(e) => setSlotIntervalMinutes(Number(e.target.value))}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                >
                  <option value={30}>A cada 30 minutos</option>
                  <option value={60}>A cada 60 minutos</option>
                  <option value={90}>A cada 90 minutos</option>
                  <option value={120}>A cada 120 minutos</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="cfg-advance"
                  className="block text-sm font-medium text-slate-800"
                >
                  Antecedência máxima para agendamentos (dias)
                </label>
                <input
                  id="cfg-advance"
                  type="number"
                  min={7}
                  max={180}
                  required
                  value={maxAdvanceDays}
                  onChange={(e) => setMaxAdvanceDays(Number(e.target.value))}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-200 pt-5">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl bg-blue-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                {savingSettings ? 'Salvando...' : 'Salvar Configurações'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Modal Explícito de Confirmação para Alterações no Google Agenda */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="google-sync-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
                <h3
                  id="google-sync-modal-title"
                  className="font-display text-lg font-bold text-slate-950"
                >
                  {confirmModal.kind === 'confirm_booking' &&
                    'Confirmar e enviar ao Google Agenda?'}
                  {confirmModal.kind === 'cancel_booking' &&
                    'Cancelar e remover do Google Agenda?'}
                  {confirmModal.kind === 'delete_booking' &&
                    'Excluir agendamento e remover do Google Agenda?'}
                  {confirmModal.kind === 'sync_single' &&
                    (confirmModal.action === 'upsert'
                      ? 'Adicionar evento no Google Agenda?'
                      : 'Remover evento do Google Agenda?')}
                  {confirmModal.kind === 'sync_batch' &&
                    `Sincronizar ${confirmModal.toUpsert.length + confirmModal.toRemove.length} agendamento(s) com o Google Agenda?`}
                </h3>
              </div>

              <button
                type="button"
                disabled={modalProcessing}
                onClick={() => setConfirmModal(null)}
                aria-label="Fechar janela"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-slate-600">
              {confirmModal.kind !== 'sync_batch' ? (
                <>
                  <p>
                    {confirmModal.kind === 'confirm_booking' &&
                      `O agendamento será confirmado no sistema e criado/atualizado na agenda "${selectedCalendarLabel}" do seu Google Agenda:`}
                    {confirmModal.kind === 'cancel_booking' &&
                      'Os horários reservados serão liberados no site e o evento vinculado será excluído da sua conta Google Agenda:'}
                    {confirmModal.kind === 'delete_booking' &&
                      'O registro será excluído permanentemente do painel e o evento correspondente será removido do Google Agenda:'}
                    {confirmModal.kind === 'sync_single' &&
                      (confirmModal.action === 'upsert'
                        ? `Um evento será criado ou atualizado na agenda "${selectedCalendarLabel}":`
                        : 'O evento vinculado a este agendamento cancelado será excluído da sua conta Google Agenda:')}
                  </p>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-950">
                      <span className="font-mono text-blue-700">
                        {confirmModal.booking.code}
                      </span>{' '}
                      · {confirmModal.booking.customerName}
                    </p>
                    <p className="font-mono tabular-nums">
                      {formatDateBR(confirmModal.booking.date)} ·{' '}
                      {formatSlotListPT(confirmModal.booking.reservedSlots)} (
                      {confirmModal.booking.equipmentCount}{' '}
                      {confirmModal.booking.equipmentCount === 1
                        ? 'equipamento'
                        : 'equipamentos'}
                      )
                    </p>
                    <p>{confirmModal.booking.customerAddress}</p>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    As seguintes alterações serão aplicadas na agenda{' '}
                    <strong className="text-slate-900">{selectedCalendarLabel}</strong>:
                  </p>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    {confirmModal.toUpsert.map((b) => (
                      <div key={`up-${b.id}`} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-900">
                          + Criar evento: {b.code} · {b.customerName}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-slate-500">
                          {formatDateBR(b.date)}
                        </span>
                      </div>
                    ))}
                    {confirmModal.toRemove.map((b) => (
                      <div key={`rm-${b.id}`} className="flex items-center justify-between gap-2 text-amber-800">
                        <span className="truncate font-medium">
                          - Remover cancelado: {b.code} · {b.customerName}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {formatDateBR(b.date)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={modalProcessing}
                onClick={() => setConfirmModal(null)}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={modalProcessing}
                onClick={executeConfirmedModal}
                className={`inline-flex h-10 cursor-pointer items-center justify-center rounded-xl px-4 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                  confirmModal.kind === 'delete_booking' ||
                  confirmModal.kind === 'cancel_booking' ||
                  (confirmModal.kind === 'sync_single' &&
                    confirmModal.action === 'remove')
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {modalProcessing
                  ? 'Sincronizando...'
                  : confirmModal.kind === 'confirm_booking'
                    ? 'Confirmar e Sincronizar'
                    : confirmModal.kind === 'cancel_booking'
                      ? 'Cancelar e Remover Evento'
                      : confirmModal.kind === 'delete_booking'
                        ? 'Excluir e Remover Evento'
                        : confirmModal.kind === 'sync_single'
                          ? confirmModal.action === 'upsert'
                            ? 'Enviar para Google Agenda'
                            : 'Remover do Google Agenda'
                          : 'Sincronizar Agora'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
