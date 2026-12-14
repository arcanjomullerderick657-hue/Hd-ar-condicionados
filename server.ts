import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  addDaysToDateString,
  cancelBookingByCode,
  clearGoogleBusySlots,
  consumeNextWhatsAppNumber,
  createBlockedSlot,
  createBooking,
  deleteBlockedSlot,
  deleteBookingById,
  getAdminConfigState,
  getAdminDashboardData,
  getBookingById,
  getCalendarSettings,
  getDayAvailability,
  getKnownSiteGoogleEventIds,
  getMonthAvailability,
  getSaoPauloNow,
  lookupBookingByCode,
  lookupBookingsByPhoneAndDate,
  minutesToTime,
  replaceGoogleBusySlots,
  setupInitialAdmin,
  timeToMinutes,
  toSaoPauloDateAndMinutes,
  updateBookingCalendarSync,
  updateBookingStatus,
  updateCalendarSettings,
  verifyAdminLogin,
} from './server/db.ts';
import { formatSlotListPT } from './src/lib/constants.ts';
import type {
  BookingRecord,
  BookingStatus,
  GoogleCalendarSummary,
} from './src/types/booking.ts';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();

interface TokenPayload {
  username: string;
  exp: number;
  jti: string;
}

function signToken(username: string): string {
  const payload: TokenPayload = {
    username,
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!parsed.username || !parsed.exp || !parsed.jti) return null;
    if (Date.now() > parsed.exp) return null;
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function extractGoogleAccessToken(req: Request): string | null {
  const raw = req.headers['x-google-access-token'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildGoogleCalendarEventPayload(booking: BookingRecord) {
  const firstSlot = booking.reservedSlots[0] || booking.timeSlot;
  const startMin = timeToMinutes(firstSlot);
  const endMin = startMin + Math.max(30, booking.durationMinutes || 60);
  const startHHMM = minutesToTime(startMin);
  const endHHMM = minutesToTime(endMin);
  const slotsFormatted = formatSlotListPT(booking.reservedSlots);

  const statusTag = booking.status === 'confirmed' ? 'Confirmado' : 'Pendente';

  const descriptionLines = [
    'Serviço: Higienização de Ar-Condicionado — HD AR-CONDICIONADOS',
    `Status no site: ${statusTag}`,
    `Código da reserva: ${booking.code}`,
    `Cliente: ${booking.customerName}`,
    `Telefone / WhatsApp: ${booking.customerPhone}`,
    `Equipamentos: ${booking.equipmentCount} ${booking.equipmentCount === 1 ? 'aparelho' : 'aparelhos'}`,
    `Horários reservados: ${slotsFormatted} (${booking.slotsCount} ${booking.slotsCount === 1 ? 'horário' : 'horários'})`,
    `Endereço: ${booking.customerAddress}`,
  ];
  if (booking.notes) {
    descriptionLines.push(`Observações: ${booking.notes}`);
  }

  return {
    summary: `Higienização (${booking.equipmentCount}x) — ${booking.customerName} [${booking.code}] (${statusTag})`,
    location: booking.customerAddress,
    description: descriptionLines.join('\n'),
    start: {
      dateTime: `${booking.date}T${startHHMM}:00-03:00`,
      timeZone: 'America/Sao_Paulo',
    },
    end: {
      dateTime: `${booking.date}T${endHHMM}:00-03:00`,
      timeZone: 'America/Sao_Paulo',
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 60 },
        { method: 'popup', minutes: 15 },
      ],
    },
  };
}

interface AuthenticatedRequest extends Request {
  adminUser?: string;
  tokenPayload?: TokenPayload;
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Autenticação administrativa necessária.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    return;
  }
  req.adminUser = payload.username;
  req.tokenPayload = payload;
  next();
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return true;
  }
  return entry.count < 8;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearLoginAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

const phoneLookupAttempts = new Map<string, { count: number; resetAt: number }>();

function checkPhoneLookupRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = phoneLookupAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    phoneLookupAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 20) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // --- Public Booking & Availability Routes ---

  app.get('/api/availability', (req: Request, res: Response) => {
    try {
      const date = String(req.query.date || '');
      const equipmentCount = Number(req.query.equipmentCount || 1);
      const availability = getDayAvailability(date, equipmentCount);
      res.json(availability);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao consultar disponibilidade.',
      });
    }
  });

  app.get('/api/availability/month', (req: Request, res: Response) => {
    try {
      const year = Number(req.query.year);
      const month = Number(req.query.month);
      const equipmentCount = Number(req.query.equipmentCount || 1);
      const summary = getMonthAvailability(year, month, equipmentCount);
      res.json(summary);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao consultar calendário.',
      });
    }
  });

  app.post('/api/bookings', (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const equipmentCount = Number(body.equipmentCount);
      if (
        typeof body.date !== 'string' ||
        typeof body.timeSlot !== 'string' ||
        !Number.isInteger(equipmentCount) ||
        equipmentCount < 1 ||
        typeof body.customerName !== 'string' ||
        typeof body.customerPhone !== 'string' ||
        typeof body.customerAddress !== 'string'
      ) {
        res.status(400).json({
          error: 'Preencha todos os campos obrigatórios corretamente.',
        });
        return;
      }

      const booking = createBooking({
        date: body.date,
        timeSlot: body.timeSlot,
        equipmentCount,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerAddress: body.customerAddress,
        notes: typeof body.notes === 'string' ? body.notes : '',
      });

      res.status(201).json(booking);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Não foi possível concluir o agendamento.',
      });
    }
  });

  app.get('/api/bookings/lookup', (req: Request, res: Response) => {
    const code = String(req.query.code || '');
    if (!code.trim()) {
      res.status(400).json({ error: 'Informe o código da reserva.' });
      return;
    }
    const booking = lookupBookingByCode(code);
    if (!booking) {
      res.status(404).json({
        error: 'Nenhuma reserva encontrada com este código. Confira os caracteres informados.',
      });
      return;
    }
    res.json(booking);
  });

  app.get('/api/bookings/lookup-by-phone', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkPhoneLookupRateLimit(ip)) {
      res.status(429).json({
        error: 'Muitas consultas seguidas. Aguarde alguns minutos e tente novamente.',
      });
      return;
    }

    try {
      const phone = String(req.query.phone || '');
      const date = String(req.query.date || '');
      const bookings = lookupBookingsByPhoneAndDate(phone, date);
      if (bookings.length === 0) {
        res.status(404).json({
          error:
            'Nenhum agendamento ativo encontrado para este telefone e data. Confira os dados ou fale pelo WhatsApp.',
        });
        return;
      }
      res.json({ bookings });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao buscar agendamento.',
      });
    }
  });

  app.post('/api/bookings/cancel', (req: Request, res: Response) => {
    try {
      const code = req.body?.code;
      if (typeof code !== 'string' || !code.trim()) {
        res.status(400).json({ error: 'Código da reserva obrigatório.' });
        return;
      }
      const cancelled = cancelBookingByCode(code);
      res.json(cancelled);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Não foi possível cancelar a reserva.',
      });
    }
  });

  app.get('/api/whatsapp/redirect', (req: Request, res: Response) => {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const targetDigits = consumeNextWhatsAppNumber();
    const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
    const safeText = rawText.slice(0, 1500);
    const destination = safeText
      ? `https://wa.me/${targetDigits}?text=${encodeURIComponent(safeText)}`
      : `https://wa.me/${targetDigits}`;

    res.redirect(302, destination);
  });

  // --- Admin Auth Routes ---

  app.get('/api/admin/auth-status', (req: Request, res: Response) => {
    const state = getAdminConfigState();
    const token = extractBearerToken(req);
    const payload = token ? verifyToken(token) : null;

    res.json({
      configured: state.configured,
      envConfigured: state.envConfigured,
      authenticated: Boolean(payload),
      username: payload?.username ?? null,
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    try {
      const username = req.body?.username;
      const password = req.body?.password;
      if (typeof username !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
        return;
      }
      const savedUsername = setupInitialAdmin(username, password);
      const token = signToken(savedUsername);
      res.status(201).json({ token, username: savedUsername });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao configurar acesso.',
      });
    }
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkLoginRateLimit(ip)) {
      res.status(429).json({
        error: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.',
      });
      return;
    }

    const username = req.body?.username;
    const password = req.body?.password;
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Informe usuário e senha.' });
      return;
    }

    const validUser = verifyAdminLogin(username, password);
    if (!validUser) {
      recordFailedLogin(ip);
      res.status(401).json({ error: 'Usuário ou senha incorretos.' });
      return;
    }

    clearLoginAttempts(ip);
    const token = signToken(validUser);
    res.json({ token, username: validUser });
  });

  app.post('/api/admin/logout', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    if (req.tokenPayload?.jti) {
      revokedTokens.add(req.tokenPayload.jti);
    }
    res.json({ ok: true });
  });

  // --- Protected Admin Data Routes ---

  app.get('/api/admin/dashboard', requireAdmin, (req: Request, res: Response) => {
    try {
      const data = getAdminDashboardData({
        period: typeof req.query.period === 'string' ? req.query.period : 'all',
        date: typeof req.query.date === 'string' ? req.query.date : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : 'all',
        search: typeof req.query.search === 'string' ? req.query.search : '',
      });
      res.json(data);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao carregar painel.',
      });
    }
  });

  app.patch(
    '/api/admin/bookings/:id/status',
    requireAdmin,
    (req: Request, res: Response) => {
      try {
        const id = Number(req.params.id);
        const status = req.body?.status as BookingStatus;
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID de agendamento inválido.' });
          return;
        }
        const updated = updateBookingStatus(id, status);
        res.json(updated);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erro ao atualizar status.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/bookings/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID inválido.' });
          return;
        }
        deleteBookingById(id);
        res.json({ ok: true });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erro ao excluir agendamento.',
        });
      }
    }
  );

  app.post('/api/admin/blocks', requireAdmin, (req: Request, res: Response) => {
    try {
      const date = req.body?.date;
      const timeSlot = req.body?.timeSlot ?? null;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      if (typeof date !== 'string') {
        res.status(400).json({ error: 'Data obrigatória.' });
        return;
      }
      if (timeSlot !== null && typeof timeSlot !== 'string') {
        res.status(400).json({ error: 'Horário inválido.' });
        return;
      }
      const created = createBlockedSlot({ date, timeSlot, reason });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao bloquear horário.',
      });
    }
  });

  app.delete(
    '/api/admin/blocks/:id',
    requireAdmin,
    (req: Request, res: Response) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'ID inválido.' });
          return;
        }
        deleteBlockedSlot(id);
        res.json({ ok: true });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erro ao liberar bloqueio.',
        });
      }
    }
  );

  app.put('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const updated = updateCalendarSettings({
        startHour: String(body.startHour || ''),
        endHour: String(body.endHour || ''),
        slotDurationMinutes: Number(body.slotDurationMinutes),
        slotIntervalMinutes: Number(body.slotIntervalMinutes),
        maxAdvanceDays: Number(body.maxAdvanceDays),
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar configurações.',
      });
    }
  });

  // --- Protected Google Calendar Sync Routes ---

  app.get(
    '/api/admin/calendar/calendars',
    requireAdmin,
    async (req: Request, res: Response) => {
      const googleToken = extractGoogleAccessToken(req);
      if (!googleToken) {
        res.status(401).json({
          error: 'Conecte sua conta Google Agenda primeiro.',
          code: 'GOOGLE_AUTH_REQUIRED',
        });
        return;
      }

      try {
        const gRes = await fetch(
          'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer',
          {
            headers: { Authorization: `Bearer ${googleToken}` },
          }
        );

        if (gRes.status === 401) {
          res.status(401).json({
            error: 'Sessão do Google Agenda expirou. Conecte novamente sua conta Google.',
            code: 'GOOGLE_AUTH_EXPIRED',
          });
          return;
        }

        const data = (await gRes.json()) as {
          items?: Array<{
            id?: string;
            summary?: string;
            primary?: boolean;
            accessRole?: string;
          }>;
          error?: { message?: string };
        };

        if (!gRes.ok) {
          res.status(502).json({
            error: data.error?.message || 'Não foi possível listar suas agendas do Google.',
          });
          return;
        }

        const calendars: GoogleCalendarSummary[] = (data.items || [])
          .filter((item) => Boolean(item.id))
          .map((item) => ({
            id: item.id!,
            summary: item.summary || item.id!,
            primary: Boolean(item.primary),
            accessRole: item.accessRole || 'writer',
          }))
          .sort((a, b) => Number(b.primary) - Number(a.primary));

        res.json({ calendars });
      } catch {
        res.status(502).json({
          error: 'Erro de comunicação ao consultar suas agendas do Google.',
        });
      }
    }
  );

  app.post(
    '/api/admin/calendar/pull',
    requireAdmin,
    async (req: Request, res: Response) => {
      const googleToken = extractGoogleAccessToken(req);
      if (!googleToken) {
        res.status(401).json({
          error: 'Conecte sua conta Google Agenda primeiro.',
          code: 'GOOGLE_AUTH_REQUIRED',
        });
        return;
      }

      const targetCalendarId =
        typeof req.body?.calendarId === 'string' && req.body.calendarId.trim().length > 0
          ? req.body.calendarId.trim()
          : 'primary';
      const calendarLabel =
        typeof req.body?.calendarLabel === 'string' && req.body.calendarLabel.trim().length > 0
          ? req.body.calendarLabel.trim()
          : 'Agenda Principal';

      try {
        const now = getSaoPauloNow();
        const settings = getCalendarSettings();
        const maxDate = addDaysToDateString(now.date, settings.maxAdvanceDays);
        const timeMin = `${now.date}T00:00:00-03:00`;
        const timeMax = `${maxDate}T23:59:59-03:00`;

        type GoogleEventItem = {
          id?: string;
          status?: string;
          transparency?: string;
          summary?: string;
          start?: { dateTime?: string; date?: string };
          end?: { dateTime?: string; date?: string };
        };

        const allItems: GoogleEventItem[] = [];
        let pageToken: string | undefined;

        for (let page = 0; page < 8; page++) {
          const url = new URL(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(targetCalendarId)}/events`
          );
          url.searchParams.set('singleEvents', 'true');
          url.searchParams.set('orderBy', 'startTime');
          url.searchParams.set('timeMin', timeMin);
          url.searchParams.set('timeMax', timeMax);
          url.searchParams.set('maxResults', '250');
          if (pageToken) {
            url.searchParams.set('pageToken', pageToken);
          }

          const gRes = await fetch(url.toString(), {
            headers: { Authorization: `Bearer ${googleToken}` },
          });

          if (gRes.status === 401) {
            res.status(401).json({
              error: 'Sessão do Google Agenda expirou. Reconecte sua conta Google.',
              code: 'GOOGLE_AUTH_EXPIRED',
            });
            return;
          }

          const data = (await gRes.json().catch(() => ({}))) as {
            items?: GoogleEventItem[];
            nextPageToken?: string;
            error?: { message?: string };
          };

          if (!gRes.ok) {
            res.status(502).json({
              error:
                data.error?.message ||
                'Não foi possível importar os compromissos do Google Agenda.',
            });
            return;
          }

          if (Array.isArray(data.items)) {
            allItems.push(...data.items);
          }
          if (!data.nextPageToken) {
            break;
          }
          pageToken = data.nextPageToken;
        }

        const knownSiteIds = getKnownSiteGoogleEventIds();
        const entries: Array<{
          googleEventId: string;
          date: string;
          startMinutes: number;
          endMinutes: number;
          summary: string;
        }> = [];
        const importedUniqueIds = new Set<string>();

        for (const item of allItems) {
          if (!item.id) continue;
          if (item.status === 'cancelled') continue;
          if (item.transparency === 'transparent') continue;
          if (knownSiteIds.has(item.id)) continue;

          const summary = (item.summary || 'Compromisso Google Agenda').trim();

          if (item.start?.dateTime && item.end?.dateTime) {
            const startDt = new Date(item.start.dateTime);
            const endDt = new Date(item.end.dateTime);
            if (
              Number.isNaN(startDt.getTime()) ||
              Number.isNaN(endDt.getTime()) ||
              endDt.getTime() <= startDt.getTime()
            ) {
              continue;
            }

            const startSP = toSaoPauloDateAndMinutes(startDt);
            const endSP = toSaoPauloDateAndMinutes(endDt);
            let cursor = startSP.date;
            let guard = 0;

            while (cursor <= endSP.date && guard < 200) {
              guard += 1;
              if (cursor >= now.date && cursor <= maxDate) {
                const startMin = cursor === startSP.date ? startSP.minutesOfDay : 0;
                const endMin = cursor === endSP.date ? endSP.minutesOfDay : 1440;
                if (endMin > startMin) {
                  entries.push({
                    googleEventId: item.id,
                    date: cursor,
                    startMinutes: startMin,
                    endMinutes: endMin,
                    summary,
                  });
                  importedUniqueIds.add(item.id);
                }
              }
              cursor = addDaysToDateString(cursor, 1);
            }
          } else if (item.start?.date && item.end?.date) {
            let cursor = item.start.date;
            const endExclusive = item.end.date;
            let guard = 0;

            while (cursor < endExclusive && guard < 200) {
              guard += 1;
              if (cursor >= now.date && cursor <= maxDate) {
                entries.push({
                  googleEventId: item.id,
                  date: cursor,
                  startMinutes: 0,
                  endMinutes: 1440,
                  summary,
                });
                importedUniqueIds.add(item.id);
              }
              cursor = addDaysToDateString(cursor, 1);
            }
          }
        }

        const syncState = replaceGoogleBusySlots({
          calendarId: targetCalendarId,
          calendarLabel,
          entries,
          uniqueEventsCount: importedUniqueIds.size,
        });

        res.json({
          syncState,
          busySlotsCount: entries.length,
        });
      } catch {
        res.status(502).json({
          error: 'Erro de comunicação ao importar eventos do Google Agenda.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/calendar/busy',
    requireAdmin,
    (_req: Request, res: Response) => {
      try {
        const syncState = clearGoogleBusySlots();
        res.json({ syncState });
      } catch {
        res.status(500).json({
          error: 'Não foi possível limpar os horários importados do Google Agenda.',
        });
      }
    }
  );

  app.post(
    '/api/admin/bookings/:id/calendar-sync',
    requireAdmin,
    async (req: Request, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de agendamento inválido.' });
        return;
      }

      const googleToken = extractGoogleAccessToken(req);
      if (!googleToken) {
        res.status(401).json({
          error: 'Conecte sua conta Google Agenda para sincronizar.',
          code: 'GOOGLE_AUTH_REQUIRED',
        });
        return;
      }

      const action = req.body?.action;
      if (action !== 'upsert' && action !== 'remove') {
        res.status(400).json({ error: 'Ação de sincronização inválida.' });
        return;
      }

      const booking = getBookingById(id);
      if (!booking) {
        res.status(404).json({ error: 'Agendamento não encontrado.' });
        return;
      }

      const targetCalendarId =
        typeof req.body?.calendarId === 'string' && req.body.calendarId.trim().length > 0
          ? req.body.calendarId.trim()
          : 'primary';

      try {
        if (action === 'remove') {
          if (booking.googleEventId) {
            const calId = booking.googleCalendarId || 'primary';
            const delRes = await fetch(
              `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(booking.googleEventId)}`,
              {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${googleToken}` },
              }
            );

            if (delRes.status === 401) {
              res.status(401).json({
                error: 'Sessão do Google Agenda expirou. Reconecte sua conta Google.',
                code: 'GOOGLE_AUTH_EXPIRED',
              });
              return;
            }

            if (!delRes.ok && delRes.status !== 404 && delRes.status !== 410) {
              const errData = (await delRes.json().catch(() => ({}))) as {
                error?: { message?: string };
              };
              const msg =
                errData.error?.message ||
                'Não foi possível remover o evento do Google Agenda.';
              const errored = updateBookingCalendarSync(id, {
                googleEventId: booking.googleEventId,
                googleCalendarId: booking.googleCalendarId,
                googleSyncedAt: booking.googleSyncedAt,
                googleSyncStatus: 'error',
                googleSyncError: msg,
              });
              res.status(502).json({ error: msg, booking: errored });
              return;
            }
          }

          const updated = updateBookingCalendarSync(id, {
            googleEventId: null,
            googleCalendarId: null,
            googleSyncedAt: new Date().toISOString(),
            googleSyncStatus: 'not_synced',
            googleSyncError: null,
          });
          res.json({ booking: updated });
          return;
        }

        // action === 'upsert'
        if (booking.status === 'cancelled') {
          res.status(400).json({
            error: 'Não é possível adicionar um agendamento cancelado ao Google Agenda.',
          });
          return;
        }

        const eventPayload = buildGoogleCalendarEventPayload(booking);

        // Se mudou de calendário, remove o evento anterior do calendário antigo
        if (
          booking.googleEventId &&
          booking.googleCalendarId &&
          booking.googleCalendarId !== targetCalendarId
        ) {
          await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(booking.googleCalendarId)}/events/${encodeURIComponent(booking.googleEventId)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${googleToken}` },
            }
          ).catch(() => undefined);
        }

        let gRes: globalThis.Response | null = null;
        if (
          booking.googleEventId &&
          (!booking.googleCalendarId || booking.googleCalendarId === targetCalendarId)
        ) {
          gRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(targetCalendarId)}/events/${encodeURIComponent(booking.googleEventId)}`,
            {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${googleToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(eventPayload),
            }
          );

          if (gRes.status === 404 || gRes.status === 410) {
            gRes = null;
          }
        }

        if (!gRes) {
          gRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(targetCalendarId)}/events`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${googleToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(eventPayload),
            }
          );
        }

        if (gRes.status === 401) {
          res.status(401).json({
            error: 'Sessão do Google Agenda expirou. Reconecte sua conta Google.',
            code: 'GOOGLE_AUTH_EXPIRED',
          });
          return;
        }

        const gData = (await gRes.json().catch(() => ({}))) as {
          id?: string;
          error?: { message?: string };
        };

        if (!gRes.ok || !gData.id) {
          const msg =
            gData.error?.message ||
            'Não foi possível salvar o evento no Google Agenda.';
          const errored = updateBookingCalendarSync(id, {
            googleEventId: booking.googleEventId,
            googleCalendarId: booking.googleCalendarId,
            googleSyncedAt: booking.googleSyncedAt,
            googleSyncStatus: 'error',
            googleSyncError: msg,
          });
          res.status(502).json({ error: msg, booking: errored });
          return;
        }

        const updated = updateBookingCalendarSync(id, {
          googleEventId: gData.id,
          googleCalendarId: targetCalendarId,
          googleSyncedAt: new Date().toISOString(),
          googleSyncStatus: 'synced',
          googleSyncError: null,
        });

        res.json({ booking: updated });
      } catch {
        const errored = updateBookingCalendarSync(id, {
          googleEventId: booking.googleEventId,
          googleCalendarId: booking.googleCalendarId,
          googleSyncedAt: booking.googleSyncedAt,
          googleSyncStatus: 'error',
          googleSyncError: 'Erro de conexão com o Google Agenda.',
        });
        res.status(502).json({
          error: 'Erro de conexão ao sincronizar com o Google Agenda.',
          booking: errored,
        });
      }
    }
  );

  // --- Vite / Static SPA Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HD AR-CONDICIONADOS server listening on http://localhost:${PORT}`);
  });
}

startServer();
