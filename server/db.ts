import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  calculateRequiredSlots,
  WHATSAPP_ROTATION_NUMBERS,
} from '../src/lib/constants.ts';
import type {
  AdminDashboardResponse,
  AdminIndicators,
  AlternativeSuggestion,
  BlockedSlot,
  BookingRecord,
  BookingStatus,
  CalendarSettings,
  DayAvailabilityResponse,
  GoogleBusyEvent,
  GoogleSyncState,
  GoogleSyncStatus,
  MonthAvailabilityResponse,
  MonthDaySummary,
  PublicBookingSummary,
  TimeSlotAvailability,
} from '../src/types/booking.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'hd-ar.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    date TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,
    equipment_count INTEGER NOT NULL DEFAULT 1,
    slots_count INTEGER NOT NULL DEFAULT 1,
    reserved_slots_json TEXT NOT NULL DEFAULT '[]',
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_address TEXT NOT NULL,
    appliance_model TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    google_event_id TEXT DEFAULT NULL,
    google_calendar_id TEXT DEFAULT NULL,
    google_synced_at TEXT DEFAULT NULL,
    google_sync_status TEXT NOT NULL DEFAULT 'not_synced',
    google_sync_error TEXT DEFAULT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_date
    ON bookings(date);

  CREATE TABLE IF NOT EXISTS booking_active_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    UNIQUE(date, time_slot)
  );

  CREATE INDEX IF NOT EXISTS idx_booking_active_slots_date
    ON booking_active_slots(date);

  CREATE TABLE IF NOT EXISTS blocked_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    time_slot TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_blocked_slots_unique
    ON blocked_slots(date, time_slot);

  CREATE TABLE IF NOT EXISTS calendar_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    start_hour TEXT NOT NULL DEFAULT '08:00',
    end_hour TEXT NOT NULL DEFAULT '17:00',
    slot_duration_minutes INTEGER NOT NULL DEFAULT 60,
    slot_interval_minutes INTEGER NOT NULL DEFAULT 60,
    max_advance_days INTEGER NOT NULL DEFAULT 60,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS whatsapp_rotation (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    next_index INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS google_busy_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    calendar_id TEXT NOT NULL,
    google_event_id TEXT NOT NULL,
    date TEXT NOT NULL,
    start_minutes INTEGER NOT NULL,
    end_minutes INTEGER NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE(calendar_id, google_event_id, date)
  );

  CREATE INDEX IF NOT EXISTS idx_google_busy_slots_date
    ON google_busy_slots(date);

  CREATE TABLE IF NOT EXISTS google_sync_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    calendar_id TEXT NOT NULL DEFAULT 'primary',
    calendar_label TEXT NOT NULL DEFAULT 'Agenda Principal',
    last_pulled_at TEXT DEFAULT NULL,
    imported_events_count INTEGER NOT NULL DEFAULT 0
  );
`);

// Migração segura caso o banco já exista da versão anterior
const bookingColumns = db
  .prepare('PRAGMA table_info(bookings)')
  .all() as Array<{ name: string }>;
const colNames = new Set(bookingColumns.map((c) => c.name));

if (!colNames.has('equipment_count')) {
  db.exec('ALTER TABLE bookings ADD COLUMN equipment_count INTEGER NOT NULL DEFAULT 1;');
}
if (!colNames.has('slots_count')) {
  db.exec('ALTER TABLE bookings ADD COLUMN slots_count INTEGER NOT NULL DEFAULT 1;');
}
if (!colNames.has('reserved_slots_json')) {
  db.exec("ALTER TABLE bookings ADD COLUMN reserved_slots_json TEXT NOT NULL DEFAULT '[]';");
}
if (!colNames.has('google_event_id')) {
  db.exec('ALTER TABLE bookings ADD COLUMN google_event_id TEXT DEFAULT NULL;');
}
if (!colNames.has('google_calendar_id')) {
  db.exec('ALTER TABLE bookings ADD COLUMN google_calendar_id TEXT DEFAULT NULL;');
}
if (!colNames.has('google_synced_at')) {
  db.exec('ALTER TABLE bookings ADD COLUMN google_synced_at TEXT DEFAULT NULL;');
}
if (!colNames.has('google_sync_status')) {
  db.exec("ALTER TABLE bookings ADD COLUMN google_sync_status TEXT NOT NULL DEFAULT 'not_synced';");
}
if (!colNames.has('google_sync_error')) {
  db.exec('ALTER TABLE bookings ADD COLUMN google_sync_error TEXT DEFAULT NULL;');
}

// Backfill de agendamentos ativos antigos para booking_active_slots
const existingActive = db
  .prepare(
    "SELECT id, date, time_slot, reserved_slots_json FROM bookings WHERE status != 'cancelled'"
  )
  .all() as Array<{
  id: number;
  date: string;
  time_slot: string;
  reserved_slots_json: string;
}>;

for (const row of existingActive) {
  let slots: string[] = [];
  try {
    const parsed = JSON.parse(row.reserved_slots_json);
    if (Array.isArray(parsed) && parsed.length > 0) {
      slots = parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    slots = [];
  }
  if (slots.length === 0) {
    slots = [row.time_slot];
    db.prepare('UPDATE bookings SET reserved_slots_json = ? WHERE id = ?').run(
      JSON.stringify(slots),
      row.id
    );
  }
  for (const s of slots) {
    db.prepare(
      'INSERT OR IGNORE INTO booking_active_slots (booking_id, date, time_slot) VALUES (?, ?, ?)'
    ).run(row.id, row.date, s);
  }
}

const existingSettings = db
  .prepare('SELECT id FROM calendar_settings WHERE id = 1')
  .get();
if (!existingSettings) {
  db.prepare(
    `INSERT INTO calendar_settings (id, start_hour, end_hour, slot_duration_minutes, slot_interval_minutes, max_advance_days, updated_at)
     VALUES (1, '08:00', '17:00', 60, 60, 60, ?)`
  ).run(new Date().toISOString());
}

const existingRotation = db
  .prepare('SELECT id FROM whatsapp_rotation WHERE id = 1')
  .get();
if (!existingRotation) {
  db.prepare(
    'INSERT INTO whatsapp_rotation (id, next_index, updated_at) VALUES (1, 0, ?)'
  ).run(new Date().toISOString());
}

const existingGoogleSyncState = db
  .prepare('SELECT id FROM google_sync_state WHERE id = 1')
  .get();
if (!existingGoogleSyncState) {
  db.prepare(
    "INSERT INTO google_sync_state (id, calendar_id, calendar_label, last_pulled_at, imported_events_count) VALUES (1, 'primary', 'Agenda Principal', NULL, 0)"
  ).run();
}

export function toSaoPauloDateAndMinutes(dateObj: Date): {
  date: string;
  minutesOfDay: number;
} {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dateObj);

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dateObj);

  const getPart = (parts: Intl.DateTimeFormatPart[], type: string): string =>
    parts.find((p) => p.type === type)?.value ?? '00';

  const year = getPart(dateParts, 'year');
  const month = getPart(dateParts, 'month');
  const day = getPart(dateParts, 'day');
  const hour = Number(getPart(timeParts, 'hour')) % 24;
  const minute = Number(getPart(timeParts, 'minute'));

  return {
    date: `${year}-${month}-${day}`,
    minutesOfDay: hour * 60 + minute,
  };
}

export function getSaoPauloNow(): { date: string; minutesOfDay: number } {
  return toSaoPauloDateAndMinutes(new Date());
}

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTimeString(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const [h, m] = timeStr.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getDayOfWeekUTC(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function normalizeEquipmentCount(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
    return 1;
  }
  return Math.min(n, 20);
}

export function getCalendarSettings(): CalendarSettings {
  const row = db
    .prepare(
      'SELECT start_hour, end_hour, slot_duration_minutes, slot_interval_minutes, max_advance_days, updated_at FROM calendar_settings WHERE id = 1'
    )
    .get() as {
    start_hour: string;
    end_hour: string;
    slot_duration_minutes: number;
    slot_interval_minutes: number;
    max_advance_days: number;
    updated_at: string;
  };

  return {
    startHour: row.start_hour,
    endHour: row.end_hour,
    slotDurationMinutes: row.slot_duration_minutes,
    slotIntervalMinutes: row.slot_interval_minutes,
    maxAdvanceDays: row.max_advance_days,
    updatedAt: row.updated_at,
  };
}

export function updateCalendarSettings(input: {
  startHour: string;
  endHour: string;
  slotDurationMinutes: number;
  slotIntervalMinutes: number;
  maxAdvanceDays: number;
}): CalendarSettings {
  if (!isValidTimeString(input.startHour) || !isValidTimeString(input.endHour)) {
    throw new Error('Horários inválidos. Utilize o formato HH:MM.');
  }
  const startMin = timeToMinutes(input.startHour);
  const endMin = timeToMinutes(input.endHour);

  if (startMin < 8 * 60 || endMin > 17 * 60 || startMin >= endMin) {
    throw new Error(
      'O horário de atendimento deve estar entre 08:00 e 17:00, com início anterior ao término.'
    );
  }

  const duration = Number(input.slotDurationMinutes);
  const interval = Number(input.slotIntervalMinutes);
  const maxAdvance = Number(input.maxAdvanceDays);

  if (!Number.isInteger(duration) || duration < 30 || duration > 240) {
    throw new Error('A duração do atendimento deve ser entre 30 e 240 minutos.');
  }
  if (!Number.isInteger(interval) || interval < 30 || interval > 180) {
    throw new Error('O intervalo entre horários deve ser entre 30 e 180 minutos.');
  }
  if (!Number.isInteger(maxAdvance) || maxAdvance < 7 || maxAdvance > 180) {
    throw new Error('A antecedência máxima deve ser entre 7 e 180 dias.');
  }
  if (startMin + duration > endMin) {
    throw new Error('A duração não cabe dentro da janela de atendimento configurada.');
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE calendar_settings
     SET start_hour = ?, end_hour = ?, slot_duration_minutes = ?, slot_interval_minutes = ?, max_advance_days = ?, updated_at = ?
     WHERE id = 1`
  ).run(input.startHour, input.endHour, duration, interval, maxAdvance, nowIso);

  return getCalendarSettings();
}

export function generateCandidateSlots(settings: CalendarSettings): string[] {
  const startMin = timeToMinutes(settings.startHour);
  const endMin = timeToMinutes(settings.endHour);
  const slots: string[] = [];

  for (
    let m = startMin;
    m + settings.slotDurationMinutes <= endMin;
    m += settings.slotIntervalMinutes
  ) {
    slots.push(minutesToTime(m));
  }
  return slots;
}

function buildDaySlotMatrix(
  dateStr: string,
  settings: CalendarSettings,
  now: { date: string; minutesOfDay: number },
  blockedTimes: Set<string>,
  activeSlotTimes: Set<string>,
  activeBookingSpans: Array<{ startMin: number; endMin: number }>,
  requiredSlots: number
): TimeSlotAvailability[] {
  const candidates = generateCandidateSlots(settings);

  const rawSlots = candidates.map((time) => {
    const slotStart = timeToMinutes(time);
    const slotEnd = slotStart + settings.slotDurationMinutes;

    if (dateStr === now.date && slotStart <= now.minutesOfDay + 30) {
      return { time, available: false, reason: 'past' as const };
    }
    if (blockedTimes.has(time)) {
      return { time, available: false, reason: 'blocked' as const };
    }
    if (activeSlotTimes.has(time)) {
      return { time, available: false, reason: 'booked' as const };
    }
    const overlapsSpan = activeBookingSpans.some(
      (sp) => slotStart < sp.endMin && sp.startMin < slotEnd
    );
    if (overlapsSpan) {
      return { time, available: false, reason: 'booked' as const };
    }
    return { time, available: true };
  });

  return rawSlots.map((slot, idx) => {
    if (!slot.available) {
      return {
        time: slot.time,
        available: false,
        canStartBooking: false,
        consecutiveSlots: [],
        reason: slot.reason,
      };
    }

    const consecutive: string[] = [];
    for (let offset = 0; offset < requiredSlots; offset++) {
      const target = rawSlots[idx + offset];
      if (!target || !target.available) {
        break;
      }
      if (offset > 0) {
        const prevMin = timeToMinutes(rawSlots[idx + offset - 1].time);
        const curMin = timeToMinutes(target.time);
        if (curMin - prevMin !== settings.slotIntervalMinutes) {
          break;
        }
      }
      consecutive.push(target.time);
    }

    const canStartBooking = consecutive.length === requiredSlots;

    return {
      time: slot.time,
      available: true,
      canStartBooking,
      consecutiveSlots: canStartBooking ? consecutive : [],
      reason: canStartBooking ? undefined : 'insufficient',
    };
  });
}

function getActiveBookingSpansForDate(
  dateStr: string,
  settings: CalendarSettings
): {
  activeSlotTimes: Set<string>;
  activeBookingSpans: Array<{ startMin: number; endMin: number }>;
} {
  const slotRows = db
    .prepare('SELECT time_slot FROM booking_active_slots WHERE date = ?')
    .all(dateStr) as Array<{ time_slot: string }>;

  const activeSlotTimes = new Set(slotRows.map((r) => r.time_slot));

  const bookingRows = db
    .prepare(
      "SELECT time_slot, duration_minutes, reserved_slots_json FROM bookings WHERE date = ? AND status != 'cancelled'"
    )
    .all(dateStr) as Array<{
    time_slot: string;
    duration_minutes: number;
    reserved_slots_json: string;
  }>;

  const activeBookingSpans: Array<{ startMin: number; endMin: number }> = [];
  for (const b of bookingRows) {
    let parsed: string[] = [];
    try {
      const arr = JSON.parse(b.reserved_slots_json);
      if (Array.isArray(arr)) parsed = arr;
    } catch {
      parsed = [];
    }
    if (parsed.length > 0) {
      for (const s of parsed) {
        activeSlotTimes.add(s);
        const st = timeToMinutes(s);
        activeBookingSpans.push({
          startMin: st,
          endMin: st + settings.slotDurationMinutes,
        });
      }
    } else {
      const st = timeToMinutes(b.time_slot);
      activeBookingSpans.push({
        startMin: st,
        endMin: st + b.duration_minutes,
      });
    }
  }

  const googleBusyRows = db
    .prepare('SELECT start_minutes, end_minutes FROM google_busy_slots WHERE date = ?')
    .all(dateStr) as Array<{ start_minutes: number; end_minutes: number }>;

  for (const g of googleBusyRows) {
    activeBookingSpans.push({
      startMin: g.start_minutes,
      endMin: g.end_minutes,
    });
  }

  return { activeSlotTimes, activeBookingSpans };
}

export function findAlternativeSuggestions(
  equipmentCountRaw: number,
  excludeDate?: string,
  limit = 4
): AlternativeSuggestion[] {
  const equipmentCount = normalizeEquipmentCount(equipmentCountRaw);
  const requiredSlots = calculateRequiredSlots(equipmentCount);
  const settings = getCalendarSettings();
  const now = getSaoPauloNow();
  const suggestions: AlternativeSuggestion[] = [];

  for (let offset = 0; offset <= settings.maxAdvanceDays; offset++) {
    const candidateDate = addDaysToDateString(now.date, offset);
    if (excludeDate && candidateDate === excludeDate) continue;

    const dow = getDayOfWeekUTC(candidateDate);
    if (dow === 0 || dow === 6) continue;

    const blocks = db
      .prepare('SELECT time_slot FROM blocked_slots WHERE date = ?')
      .all(candidateDate) as Array<{ time_slot: string }>;
    if (blocks.some((b) => b.time_slot === '')) continue;

    const blockedTimes = new Set(
      blocks.filter((b) => b.time_slot !== '').map((b) => b.time_slot)
    );
    const { activeSlotTimes, activeBookingSpans } = getActiveBookingSpansForDate(
      candidateDate,
      settings
    );

    const matrix = buildDaySlotMatrix(
      candidateDate,
      settings,
      now,
      blockedTimes,
      activeSlotTimes,
      activeBookingSpans,
      requiredSlots
    );

    const firstValid = matrix.find((s) => s.canStartBooking);
    if (firstValid) {
      suggestions.push({
        date: candidateDate,
        firstStartTime: firstValid.time,
        consecutiveSlots: firstValid.consecutiveSlots,
      });
      if (suggestions.length >= limit) break;
    }
  }

  return suggestions;
}

export function getDayAvailability(
  dateStr: string,
  equipmentCountRaw = 1
): DayAvailabilityResponse {
  if (!isValidDateString(dateStr)) {
    throw new Error('Data inválida.');
  }
  const equipmentCount = normalizeEquipmentCount(equipmentCountRaw);
  const requiredSlots = calculateRequiredSlots(equipmentCount);
  const settings = getCalendarSettings();
  const now = getSaoPauloNow();
  const maxDate = addDaysToDateString(now.date, settings.maxAdvanceDays);
  const dow = getDayOfWeekUTC(dateStr);
  const isWeekend = dow === 0 || dow === 6;
  const isPast = dateStr < now.date;
  const isBeyondWindow = dateStr > maxDate;

  const blocks = db
    .prepare('SELECT time_slot, reason FROM blocked_slots WHERE date = ?')
    .all(dateStr) as Array<{ time_slot: string; reason: string }>;

  const fullDayBlock = blocks.find((b) => b.time_slot === '');
  const isDayBlocked = Boolean(fullDayBlock);
  const blockReason = fullDayBlock?.reason || null;

  if (isWeekend || isPast || isBeyondWindow || isDayBlocked) {
    return {
      date: dateStr,
      today: now.date,
      equipmentCount,
      requiredSlots,
      isPast,
      isBeyondWindow,
      isWeekend,
      isDayBlocked,
      blockReason,
      hasSufficientConsecutive: false,
      settings,
      slots: [],
      alternatives: isWeekend || isDayBlocked
        ? findAlternativeSuggestions(equipmentCount, dateStr, 3)
        : [],
    };
  }

  const blockedTimes = new Set(
    blocks.filter((b) => b.time_slot !== '').map((b) => b.time_slot)
  );
  const { activeSlotTimes, activeBookingSpans } = getActiveBookingSpansForDate(
    dateStr,
    settings
  );

  const slots = buildDaySlotMatrix(
    dateStr,
    settings,
    now,
    blockedTimes,
    activeSlotTimes,
    activeBookingSpans,
    requiredSlots
  );

  const hasSufficientConsecutive = slots.some((s) => s.canStartBooking);
  const alternatives = hasSufficientConsecutive
    ? []
    : findAlternativeSuggestions(equipmentCount, dateStr, 3);

  return {
    date: dateStr,
    today: now.date,
    equipmentCount,
    requiredSlots,
    isPast,
    isBeyondWindow,
    isWeekend,
    isDayBlocked,
    blockReason,
    hasSufficientConsecutive,
    settings,
    slots,
    alternatives,
  };
}

export function getMonthAvailability(
  year: number,
  month: number,
  equipmentCountRaw = 1
): MonthAvailabilityResponse {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('Mês ou ano inválido.');
  }

  const equipmentCount = normalizeEquipmentCount(equipmentCountRaw);
  const requiredSlots = calculateRequiredSlots(equipmentCount);
  const now = getSaoPauloNow();
  const settings = getCalendarSettings();
  const maxDate = addDaysToDateString(now.date, settings.maxAdvanceDays);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, '0')}`;

  const monthBookings = db
    .prepare(
      "SELECT date, time_slot, duration_minutes, reserved_slots_json FROM bookings WHERE date LIKE ? AND status != 'cancelled'"
    )
    .all(`${prefix}-%`) as Array<{
    date: string;
    time_slot: string;
    duration_minutes: number;
    reserved_slots_json: string;
  }>;

  const monthBlocks = db
    .prepare('SELECT date, time_slot FROM blocked_slots WHERE date LIKE ?')
    .all(`${prefix}-%`) as Array<{ date: string; time_slot: string }>;

  const monthGoogleBusy = db
    .prepare(
      'SELECT date, start_minutes, end_minutes FROM google_busy_slots WHERE date LIKE ?'
    )
    .all(`${prefix}-%`) as Array<{
    date: string;
    start_minutes: number;
    end_minutes: number;
  }>;

  const bookingsByDate = new Map<
    string,
    {
      activeSlotTimes: Set<string>;
      activeBookingSpans: Array<{ startMin: number; endMin: number }>;
    }
  >();

  for (const b of monthBookings) {
    const entry = bookingsByDate.get(b.date) ?? {
      activeSlotTimes: new Set<string>(),
      activeBookingSpans: [],
    };
    let parsed: string[] = [];
    try {
      const arr = JSON.parse(b.reserved_slots_json);
      if (Array.isArray(arr)) parsed = arr;
    } catch {
      parsed = [];
    }
    if (parsed.length > 0) {
      for (const s of parsed) {
        entry.activeSlotTimes.add(s);
        const st = timeToMinutes(s);
        entry.activeBookingSpans.push({
          startMin: st,
          endMin: st + settings.slotDurationMinutes,
        });
      }
    } else {
      entry.activeSlotTimes.add(b.time_slot);
      const st = timeToMinutes(b.time_slot);
      entry.activeBookingSpans.push({
        startMin: st,
        endMin: st + b.duration_minutes,
      });
    }
    bookingsByDate.set(b.date, entry);
  }

  for (const g of monthGoogleBusy) {
    const entry = bookingsByDate.get(g.date) ?? {
      activeSlotTimes: new Set<string>(),
      activeBookingSpans: [],
    };
    entry.activeBookingSpans.push({
      startMin: g.start_minutes,
      endMin: g.end_minutes,
    });
    bookingsByDate.set(g.date, entry);
  }

  const blocksByDate = new Map<string, Set<string>>();
  for (const bl of monthBlocks) {
    const set = blocksByDate.get(bl.date) ?? new Set<string>();
    set.add(bl.time_slot);
    blocksByDate.set(bl.date, set);
  }

  const days: MonthDaySummary[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${prefix}-${String(d).padStart(2, '0')}`;
    const dow = getDayOfWeekUTC(dateStr);

    if (dow === 0 || dow === 6) {
      days.push({
        date: dateStr,
        status: 'weekend',
        availableCount: 0,
        availableStartCount: 0,
      });
      continue;
    }
    if (dateStr < now.date) {
      days.push({
        date: dateStr,
        status: 'past',
        availableCount: 0,
        availableStartCount: 0,
      });
      continue;
    }
    if (dateStr > maxDate) {
      days.push({
        date: dateStr,
        status: 'beyond',
        availableCount: 0,
        availableStartCount: 0,
      });
      continue;
    }

    const dayBlocks = blocksByDate.get(dateStr) ?? new Set<string>();
    if (dayBlocks.has('')) {
      days.push({
        date: dateStr,
        status: 'blocked',
        availableCount: 0,
        availableStartCount: 0,
      });
      continue;
    }

    const bookingInfo = bookingsByDate.get(dateStr) ?? {
      activeSlotTimes: new Set<string>(),
      activeBookingSpans: [],
    };

    const matrix = buildDaySlotMatrix(
      dateStr,
      settings,
      now,
      dayBlocks,
      bookingInfo.activeSlotTimes,
      bookingInfo.activeBookingSpans,
      requiredSlots
    );

    const availableCount = matrix.filter((s) => s.available).length;
    const availableStartCount = matrix.filter((s) => s.canStartBooking).length;

    days.push({
      date: dateStr,
      status: availableStartCount > 0 ? 'available' : 'full',
      availableCount,
      availableStartCount,
    });
  }

  return {
    year,
    month,
    today: now.date,
    equipmentCount,
    requiredSlots,
    days,
  };
}

function generateBookingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `HD-${suffix}`;
}

export function createBooking(input: {
  date: string;
  timeSlot: string;
  equipmentCount: number;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  notes?: string;
}): PublicBookingSummary {
  const date = input.date.trim();
  const timeSlot = input.timeSlot.trim();
  const equipmentCountRaw = Number(input.equipmentCount);
  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const customerAddress = input.customerAddress.trim();
  const notes = (input.notes ?? '').trim();

  if (!Number.isInteger(equipmentCountRaw) || equipmentCountRaw < 1 || equipmentCountRaw > 20) {
    throw new Error('Informe uma quantidade válida de equipamentos (entre 1 e 20).');
  }
  const equipmentCount = equipmentCountRaw;
  const requiredSlots = calculateRequiredSlots(equipmentCount);

  if (!isValidDateString(date)) {
    throw new Error('Selecione uma data válida.');
  }
  if (!isValidTimeString(timeSlot)) {
    throw new Error('Selecione um horário válido.');
  }
  if (customerName.length < 3 || customerName.length > 120) {
    throw new Error('Informe seu nome completo (mínimo 3 caracteres).');
  }
  const digits = customerPhone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    throw new Error('Informe um telefone/WhatsApp válido com DDD.');
  }
  if (customerAddress.length < 8 || customerAddress.length > 250) {
    throw new Error('Informe o endereço completo para o atendimento.');
  }
  if (notes.length > 500) {
    throw new Error('As observações devem ter no máximo 500 caracteres.');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const availability = getDayAvailability(date, equipmentCount);
    if (availability.isWeekend) {
      throw new Error('Atendemos apenas de segunda a sexta-feira.');
    }
    if (availability.isPast) {
      throw new Error('Não é possível agendar para datas passadas.');
    }
    if (availability.isBeyondWindow) {
      throw new Error('Data fora do período disponível para agendamento.');
    }
    if (availability.isDayBlocked) {
      throw new Error('Esta data está bloqueada para atendimento.');
    }

    const chosenSlot = availability.slots.find((s) => s.time === timeSlot);
    if (!chosenSlot || !chosenSlot.available) {
      throw new Error(
        'Este horário não está mais disponível. Escolha outro horário livre.'
      );
    }
    if (!chosenSlot.canStartBooking || chosenSlot.consecutiveSlots.length !== requiredSlots) {
      throw new Error(
        `Para ${equipmentCount} equipamento(s) são necessários ${requiredSlots} horário(s) consecutivo(s). Escolha outro horário inicial ou outra data.`
      );
    }

    const reservedSlots = chosenSlot.consecutiveSlots;
    const firstMin = timeToMinutes(reservedSlots[0]);
    const lastMin = timeToMinutes(reservedSlots[reservedSlots.length - 1]);
    const totalDuration =
      lastMin + availability.settings.slotDurationMinutes - firstMin;

    let code = generateBookingCode();
    let attempts = 0;
    while (
      db.prepare('SELECT id FROM bookings WHERE code = ?').get(code) &&
      attempts < 10
    ) {
      code = generateBookingCode();
      attempts += 1;
    }

    const nowIso = new Date().toISOString();

    const insertRes = db
      .prepare(
        `INSERT INTO bookings (
          code, date, time_slot, duration_minutes,
          equipment_count, slots_count, reserved_slots_json,
          customer_name, customer_phone, customer_address,
          appliance_model, notes, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        code,
        date,
        timeSlot,
        totalDuration,
        equipmentCount,
        requiredSlots,
        JSON.stringify(reservedSlots),
        customerName,
        customerPhone,
        customerAddress,
        '',
        notes,
        nowIso,
        nowIso
      );

    const bookingId = Number(insertRes.lastInsertRowid);
    const insertSlotStmt = db.prepare(
      'INSERT INTO booking_active_slots (booking_id, date, time_slot) VALUES (?, ?, ?)'
    );
    for (const slotTime of reservedSlots) {
      insertSlotStmt.run(bookingId, date, slotTime);
    }

    db.exec('COMMIT');

    return {
      code,
      date,
      timeSlot,
      durationMinutes: totalDuration,
      equipmentCount,
      slotsCount: requiredSlots,
      reservedSlots,
      customerName,
      customerAddress,
      notes,
      status: 'pending',
      service: 'Higienização de Ar-Condicionado',
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function parseReservedSlots(rawJson: string, fallbackSlot: string): string[] {
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // Fallback para o horário inicial
  }
  return [fallbackSlot];
}

export function lookupBookingByCode(codeRaw: string): PublicBookingSummary | null {
  const code = codeRaw.trim().toUpperCase();
  if (!/^HD-[A-Z0-9]{4,10}$/.test(code)) {
    return null;
  }

  const row = db
    .prepare(
      `SELECT code, date, time_slot, duration_minutes, equipment_count, slots_count, reserved_slots_json,
              customer_name, customer_address, appliance_model, notes, status
       FROM bookings WHERE code = ?`
    )
    .get(code) as
    | {
        code: string;
        date: string;
        time_slot: string;
        duration_minutes: number;
        equipment_count: number;
        slots_count: number;
        reserved_slots_json: string;
        customer_name: string;
        customer_address: string;
        appliance_model: string;
        notes: string;
        status: BookingStatus;
      }
    | undefined;

  if (!row) return null;

  const reservedSlots = parseReservedSlots(row.reserved_slots_json, row.time_slot);

  return {
    code: row.code,
    date: row.date,
    timeSlot: row.time_slot,
    durationMinutes: row.duration_minutes,
    equipmentCount: row.equipment_count ?? 1,
    slotsCount: row.slots_count ?? reservedSlots.length,
    reservedSlots,
    customerName: row.customer_name,
    customerAddress: row.customer_address,
    notes: row.notes,
    status: row.status,
    service: 'Higienização de Ar-Condicionado',
  };
}

function normalizePhoneCompareDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length >= 12) {
    return digits.slice(2);
  }
  return digits;
}

export function lookupBookingsByPhoneAndDate(
  phoneRaw: string,
  dateStr: string
): PublicBookingSummary[] {
  const date = dateStr.trim();
  if (!isValidDateString(date)) {
    throw new Error('Informe uma data válida do agendamento.');
  }

  const targetDigits = normalizePhoneCompareDigits(phoneRaw);
  if (targetDigits.length < 10 || targetDigits.length > 11) {
    throw new Error('Informe um telefone/WhatsApp válido com DDD.');
  }

  const rows = db
    .prepare(
      `SELECT code, date, time_slot, duration_minutes, equipment_count, slots_count, reserved_slots_json,
              customer_name, customer_phone, customer_address, notes, status
       FROM bookings
       WHERE date = ? AND status != 'cancelled'
       ORDER BY time_slot ASC`
    )
    .all(date) as Array<{
    code: string;
    date: string;
    time_slot: string;
    duration_minutes: number;
    equipment_count: number;
    slots_count: number;
    reserved_slots_json: string;
    customer_name: string;
    customer_phone: string;
    customer_address: string;
    notes: string;
    status: BookingStatus;
  }>;

  const matched = rows.filter((row) => {
    const rowDigits = normalizePhoneCompareDigits(row.customer_phone);
    return rowDigits === targetDigits;
  });

  return matched.map((row) => {
    const reservedSlots = parseReservedSlots(row.reserved_slots_json, row.time_slot);
    return {
      code: row.code,
      date: row.date,
      timeSlot: row.time_slot,
      durationMinutes: row.duration_minutes,
      equipmentCount: row.equipment_count ?? 1,
      slotsCount: row.slots_count ?? reservedSlots.length,
      reservedSlots,
      customerName: row.customer_name,
      customerAddress: row.customer_address,
      notes: row.notes,
      status: row.status,
      service: 'Higienização de Ar-Condicionado',
    };
  });
}

export function cancelBookingByCode(codeRaw: string): PublicBookingSummary {
  const code = codeRaw.trim().toUpperCase();
  if (!/^HD-[A-Z0-9]{4,10}$/.test(code)) {
    throw new Error('Código de reserva inválido.');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db
      .prepare('SELECT id, status, google_event_id FROM bookings WHERE code = ?')
      .get(code) as
      | { id: number; status: BookingStatus; google_event_id: string | null }
      | undefined;

    if (!existing) {
      throw new Error('Reserva não encontrada. Verifique o código informado.');
    }
    if (existing.status === 'cancelled') {
      throw new Error('Este agendamento já foi cancelado anteriormente.');
    }

    const nowIso = new Date().toISOString();
    if (existing.google_event_id) {
      db.prepare(
        "UPDATE bookings SET status = 'cancelled', google_sync_status = 'needs_removal', updated_at = ? WHERE id = ?"
      ).run(nowIso, existing.id);
    } else {
      db.prepare(
        "UPDATE bookings SET status = 'cancelled', updated_at = ? WHERE id = ?"
      ).run(nowIso, existing.id);
    }

    // Libera todos os horários consecutivos vinculados a este agendamento
    db.prepare('DELETE FROM booking_active_slots WHERE booking_id = ?').run(
      existing.id
    );

    db.exec('COMMIT');

    const updated = lookupBookingByCode(code);
    if (!updated) {
      throw new Error('Erro ao carregar dados após cancelamento.');
    }
    return updated;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function mapBookingRow(row: {
  id: number;
  code: string;
  date: string;
  time_slot: string;
  duration_minutes: number;
  equipment_count: number;
  slots_count: number;
  reserved_slots_json: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  appliance_model: string;
  notes: string;
  status: string;
  google_event_id: string | null;
  google_calendar_id: string | null;
  google_synced_at: string | null;
  google_sync_status: string | null;
  google_sync_error: string | null;
  created_at: string;
  updated_at: string;
}): BookingRecord {
  const reservedSlots = parseReservedSlots(row.reserved_slots_json, row.time_slot);
  const syncStatus = (row.google_sync_status || 'not_synced') as GoogleSyncStatus;
  return {
    id: row.id,
    code: row.code,
    date: row.date,
    timeSlot: row.time_slot,
    durationMinutes: row.duration_minutes,
    equipmentCount: row.equipment_count ?? 1,
    slotsCount: row.slots_count ?? reservedSlots.length,
    reservedSlots,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerAddress: row.customer_address,
    notes: row.notes,
    status: row.status as BookingStatus,
    googleEventId: row.google_event_id ?? null,
    googleCalendarId: row.google_calendar_id ?? null,
    googleSyncedAt: row.google_synced_at ?? null,
    googleSyncStatus: syncStatus,
    googleSyncError: row.google_sync_error ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getWeekBounds(dateStr: string): { start: string; end: string } {
  const dow = getDayOfWeekUTC(dateStr);
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const start = addDaysToDateString(dateStr, diffToMonday);
  const end = addDaysToDateString(start, 6);
  return { start, end };
}

export function getAdminDashboardData(params: {
  period?: string;
  date?: string;
  status?: string;
  search?: string;
}): AdminDashboardResponse {
  const now = getSaoPauloNow();
  const refDate =
    params.date && isValidDateString(params.date) ? params.date : now.date;
  const period = params.period || 'all';
  const statusFilter = params.status || 'all';
  const search = (params.search || '').trim();

  const counts = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
        SUM(CASE WHEN status != 'cancelled' AND date >= ? THEN 1 ELSE 0 END) AS upcoming
      FROM bookings`
    )
    .get(now.date) as {
    total: number;
    confirmed: number | null;
    pending: number | null;
    cancelled: number | null;
    upcoming: number | null;
  };

  const indicators: AdminIndicators = {
    total: counts.total ?? 0,
    confirmed: counts.confirmed ?? 0,
    pending: counts.pending ?? 0,
    cancelled: counts.cancelled ?? 0,
    upcoming: counts.upcoming ?? 0,
  };

  const conditions: string[] = [];
  const queryValues: Array<string> = [];

  if (period === 'day') {
    conditions.push('date = ?');
    queryValues.push(refDate);
  } else if (period === 'week') {
    const { start, end } = getWeekBounds(refDate);
    conditions.push('date >= ? AND date <= ?');
    queryValues.push(start, end);
  } else if (period === 'month') {
    const monthPrefix = refDate.slice(0, 7);
    conditions.push('date LIKE ?');
    queryValues.push(`${monthPrefix}-%`);
  }

  if (
    statusFilter === 'pending' ||
    statusFilter === 'confirmed' ||
    statusFilter === 'cancelled'
  ) {
    conditions.push('status = ?');
    queryValues.push(statusFilter);
  }

  if (search.length > 0) {
    conditions.push(
      '(LOWER(customer_name) LIKE ? OR customer_phone LIKE ? OR LOWER(code) LIKE ?)'
    );
    const term = `%${search.toLowerCase()}%`;
    queryValues.push(term, `%${search}%`, term);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, code, date, time_slot, duration_minutes,
           equipment_count, slots_count, reserved_slots_json,
           customer_name, customer_phone, customer_address,
           appliance_model, notes, status,
           google_event_id, google_calendar_id, google_synced_at,
           google_sync_status, google_sync_error,
           created_at, updated_at
    FROM bookings
    ${whereClause}
    ORDER BY date DESC, time_slot ASC
    LIMIT 300
  `;

  const rows = db.prepare(sql).all(...queryValues) as Array<{
    id: number;
    code: string;
    date: string;
    time_slot: string;
    duration_minutes: number;
    equipment_count: number;
    slots_count: number;
    reserved_slots_json: string;
    customer_name: string;
    customer_phone: string;
    customer_address: string;
    appliance_model: string;
    notes: string;
    status: string;
    google_event_id: string | null;
    google_calendar_id: string | null;
    google_synced_at: string | null;
    google_sync_status: string | null;
    google_sync_error: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const blockRows = db
    .prepare(
      'SELECT id, date, time_slot, reason, created_at FROM blocked_slots ORDER BY date ASC, time_slot ASC'
    )
    .all() as Array<{
    id: number;
    date: string;
    time_slot: string;
    reason: string;
    created_at: string;
  }>;

  const blocks: BlockedSlot[] = blockRows.map((b) => ({
    id: b.id,
    date: b.date,
    timeSlot: b.time_slot === '' ? null : b.time_slot,
    reason: b.reason,
    createdAt: b.created_at,
  }));

  return {
    indicators,
    bookings: rows.map(mapBookingRow),
    blocks,
    googleBusyEvents: getGoogleBusyEvents(now.date),
    googleSyncState: getGoogleSyncState(),
    settings: getCalendarSettings(),
    today: now.date,
  };
}

export function updateBookingStatus(
  id: number,
  status: BookingStatus
): BookingRecord {
  if (status !== 'pending' && status !== 'confirmed' && status !== 'cancelled') {
    throw new Error('Status inválido.');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const current = db
      .prepare(
        'SELECT id, date, time_slot, duration_minutes, reserved_slots_json, status, google_event_id FROM bookings WHERE id = ?'
      )
      .get(id) as
      | {
          id: number;
          date: string;
          time_slot: string;
          duration_minutes: number;
          reserved_slots_json: string;
          status: BookingStatus;
          google_event_id: string | null;
        }
      | undefined;

    if (!current) {
      throw new Error('Agendamento não encontrado.');
    }

    const reservedSlots = parseReservedSlots(
      current.reserved_slots_json,
      current.time_slot
    );

    if (current.status === 'cancelled' && status !== 'cancelled') {
      const settings = getCalendarSettings();
      const { activeSlotTimes, activeBookingSpans } = getActiveBookingSpansForDate(
        current.date,
        settings
      );

      for (const s of reservedSlots) {
        if (activeSlotTimes.has(s)) {
          throw new Error(
            'Não é possível reativar este agendamento porque um ou mais horários já foram reservados por outro cliente.'
          );
        }
        const st = timeToMinutes(s);
        const en = st + settings.slotDurationMinutes;
        if (activeBookingSpans.some((sp) => st < sp.endMin && sp.startMin < en)) {
          throw new Error(
            'Não é possível reativar este agendamento porque há conflito de horário.'
          );
        }
      }

      const insertSlotStmt = db.prepare(
        'INSERT INTO booking_active_slots (booking_id, date, time_slot) VALUES (?, ?, ?)'
      );
      for (const s of reservedSlots) {
        insertSlotStmt.run(id, current.date, s);
      }
    }

    if (current.status !== 'cancelled' && status === 'cancelled') {
      db.prepare('DELETE FROM booking_active_slots WHERE booking_id = ?').run(id);
    }

    const nowIso = new Date().toISOString();
    if (status === 'cancelled' && current.google_event_id) {
      db.prepare(
        "UPDATE bookings SET status = ?, google_sync_status = 'needs_removal', updated_at = ? WHERE id = ?"
      ).run(status, nowIso, id);
    } else {
      db.prepare('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?').run(
        status,
        nowIso,
        id
      );
    }

    const updated = db
      .prepare(
        `SELECT id, code, date, time_slot, duration_minutes,
                equipment_count, slots_count, reserved_slots_json,
                customer_name, customer_phone, customer_address,
                appliance_model, notes, status,
                google_event_id, google_calendar_id, google_synced_at,
                google_sync_status, google_sync_error,
                created_at, updated_at
         FROM bookings WHERE id = ?`
      )
      .get(id) as {
      id: number;
      code: string;
      date: string;
      time_slot: string;
      duration_minutes: number;
      equipment_count: number;
      slots_count: number;
      reserved_slots_json: string;
      customer_name: string;
      customer_phone: string;
      customer_address: string;
      appliance_model: string;
      notes: string;
      status: string;
      google_event_id: string | null;
      google_calendar_id: string | null;
      google_synced_at: string | null;
      google_sync_status: string | null;
      google_sync_error: string | null;
      created_at: string;
      updated_at: string;
    };

    db.exec('COMMIT');
    return mapBookingRow(updated);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getBookingById(id: number): BookingRecord | null {
  const row = db
    .prepare(
      `SELECT id, code, date, time_slot, duration_minutes,
              equipment_count, slots_count, reserved_slots_json,
              customer_name, customer_phone, customer_address,
              appliance_model, notes, status,
              google_event_id, google_calendar_id, google_synced_at,
              google_sync_status, google_sync_error,
              created_at, updated_at
       FROM bookings WHERE id = ?`
    )
    .get(id) as
    | {
        id: number;
        code: string;
        date: string;
        time_slot: string;
        duration_minutes: number;
        equipment_count: number;
        slots_count: number;
        reserved_slots_json: string;
        customer_name: string;
        customer_phone: string;
        customer_address: string;
        appliance_model: string;
        notes: string;
        status: string;
        google_event_id: string | null;
        google_calendar_id: string | null;
        google_synced_at: string | null;
        google_sync_status: string | null;
        google_sync_error: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  return row ? mapBookingRow(row) : null;
}

export function updateBookingCalendarSync(
  id: number,
  sync: {
    googleEventId: string | null;
    googleCalendarId: string | null;
    googleSyncedAt: string | null;
    googleSyncStatus: GoogleSyncStatus;
    googleSyncError: string | null;
  }
): BookingRecord {
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `UPDATE bookings
       SET google_event_id = ?,
           google_calendar_id = ?,
           google_synced_at = ?,
           google_sync_status = ?,
           google_sync_error = ?,
           updated_at = ?
       WHERE id = ?`
    )
    .run(
      sync.googleEventId,
      sync.googleCalendarId,
      sync.googleSyncedAt,
      sync.googleSyncStatus,
      sync.googleSyncError,
      nowIso,
      id
    );

  if (res.changes === 0) {
    throw new Error('Agendamento não encontrado.');
  }
  const updated = getBookingById(id);
  if (!updated) {
    throw new Error('Agendamento não encontrado.');
  }
  return updated;
}

export function deleteBookingById(id: number): void {
  const result = db.prepare('DELETE FROM bookings WHERE id = ?').run(id);
  if (result.changes === 0) {
    throw new Error('Agendamento não encontrado.');
  }
}

export function createBlockedSlot(input: {
  date: string;
  timeSlot: string | null;
  reason?: string;
}): BlockedSlot {
  const date = input.date.trim();
  const timeSlot = input.timeSlot ? input.timeSlot.trim() : '';
  const reason = (input.reason || '').trim().slice(0, 160);

  if (!isValidDateString(date)) {
    throw new Error('Data inválida para bloqueio.');
  }
  if (timeSlot !== '' && !isValidTimeString(timeSlot)) {
    throw new Error('Horário inválido para bloqueio.');
  }

  const existing = db
    .prepare('SELECT id FROM blocked_slots WHERE date = ? AND time_slot = ?')
    .get(date, timeSlot);
  if (existing) {
    throw new Error('Esta data ou horário já está bloqueado.');
  }

  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      'INSERT INTO blocked_slots (date, time_slot, reason, created_at) VALUES (?, ?, ?, ?)'
    )
    .run(date, timeSlot, reason, nowIso);

  return {
    id: Number(res.lastInsertRowid),
    date,
    timeSlot: timeSlot === '' ? null : timeSlot,
    reason,
    createdAt: nowIso,
  };
}

export function deleteBlockedSlot(id: number): void {
  const res = db.prepare('DELETE FROM blocked_slots WHERE id = ?').run(id);
  if (res.changes === 0) {
    throw new Error('Bloqueio não encontrado.');
  }
}

// --- Admin Authentication Storage & Password Hashing ---

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function safeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getAdminConfigState(): {
  envConfigured: boolean;
  dbConfigured: boolean;
  configured: boolean;
} {
  const envUser = (process.env.ADMIN_USERNAME || '').trim();
  const envPass = (process.env.ADMIN_PASSWORD || '').trim();
  const envConfigured = envUser.length > 0 && envPass.length > 0;
  const row = db
    .prepare('SELECT id FROM admin_credentials WHERE id = 1')
    .get();
  const dbConfigured = Boolean(row);

  return {
    envConfigured,
    dbConfigured,
    configured: envConfigured || dbConfigured,
  };
}

export function setupInitialAdmin(usernameRaw: string, password: string): string {
  const state = getAdminConfigState();
  if (state.envConfigured) {
    throw new Error(
      'As credenciais administrativas já estão configuradas pelas variáveis de ambiente.'
    );
  }
  if (state.dbConfigured) {
    throw new Error('O acesso administrativo inicial já foi configurado.');
  }

  const username = usernameRaw.trim();
  if (username.length < 3 || username.length > 60) {
    throw new Error('O usuário deve ter entre 3 e 60 caracteres.');
  }
  if (password.length < 6 || password.length > 128) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }

  const passwordHash = hashPassword(password);
  const nowIso = new Date().toISOString();

  db.prepare(
    'INSERT INTO admin_credentials (id, username, password_hash, created_at) VALUES (1, ?, ?, ?)'
  ).run(username, passwordHash, nowIso);

  return username;
}

export function verifyAdminLogin(
  usernameRaw: string,
  password: string
): string | null {
  const username = usernameRaw.trim();
  const envUser = (process.env.ADMIN_USERNAME || '').trim();
  const envPass = (process.env.ADMIN_PASSWORD || '').trim();

  if (envUser.length > 0 && envPass.length > 0) {
    if (safeEqualString(username, envUser) && safeEqualString(password, envPass)) {
      return envUser;
    }
    return null;
  }

  const row = db
    .prepare('SELECT username, password_hash FROM admin_credentials WHERE id = 1')
    .get() as { username: string; password_hash: string } | undefined;

  if (!row) return null;

  if (
    safeEqualString(username.toLowerCase(), row.username.toLowerCase()) &&
    verifyPassword(password, row.password_hash)
  ) {
    return row.username;
  }

  return null;
}

export function consumeNextWhatsAppNumber(): string {
  const total = WHATSAPP_ROTATION_NUMBERS.length;
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare('SELECT next_index FROM whatsapp_rotation WHERE id = 1')
      .get() as { next_index: number } | undefined;

    const currentIndex =
      row && Number.isInteger(row.next_index) && row.next_index >= 0
        ? row.next_index % total
        : 0;

    const selectedNumber = WHATSAPP_ROTATION_NUMBERS[currentIndex];
    const nextIndex = (currentIndex + 1) % total;

    if (row) {
      db.prepare(
        'UPDATE whatsapp_rotation SET next_index = ?, updated_at = ? WHERE id = 1'
      ).run(nextIndex, nowIso);
    } else {
      db.prepare(
        'INSERT INTO whatsapp_rotation (id, next_index, updated_at) VALUES (1, ?, ?)'
      ).run(nextIndex, nowIso);
    }

    db.exec('COMMIT');
    return selectedNumber;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// --- Google Calendar Busy Sync Storage ---

export function getKnownSiteGoogleEventIds(): Set<string> {
  const rows = db
    .prepare(
      'SELECT DISTINCT google_event_id FROM bookings WHERE google_event_id IS NOT NULL'
    )
    .all() as Array<{ google_event_id: string }>;
  return new Set(rows.map((r) => r.google_event_id));
}

export function getGoogleSyncState(): GoogleSyncState {
  const row = db
    .prepare(
      'SELECT calendar_id, calendar_label, last_pulled_at, imported_events_count FROM google_sync_state WHERE id = 1'
    )
    .get() as
    | {
        calendar_id: string;
        calendar_label: string;
        last_pulled_at: string | null;
        imported_events_count: number;
      }
    | undefined;

  if (!row) {
    return {
      calendarId: 'primary',
      calendarLabel: 'Agenda Principal',
      lastPulledAt: null,
      importedEventsCount: 0,
    };
  }

  return {
    calendarId: row.calendar_id,
    calendarLabel: row.calendar_label,
    lastPulledAt: row.last_pulled_at,
    importedEventsCount: row.imported_events_count,
  };
}

export function getGoogleBusyEvents(fromDate: string): GoogleBusyEvent[] {
  const rows = db
    .prepare(
      `SELECT id, calendar_id, google_event_id, date, start_minutes, end_minutes, summary, updated_at
       FROM google_busy_slots
       WHERE date >= ?
       ORDER BY date ASC, start_minutes ASC
       LIMIT 100`
    )
    .all(fromDate) as Array<{
    id: number;
    calendar_id: string;
    google_event_id: string;
    date: string;
    start_minutes: number;
    end_minutes: number;
    summary: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    calendarId: r.calendar_id,
    googleEventId: r.google_event_id,
    date: r.date,
    startMinutes: r.start_minutes,
    endMinutes: r.end_minutes,
    startTime: r.start_minutes === 0 && r.end_minutes >= 1440 ? '00:00' : minutesToTime(r.start_minutes),
    endTime: r.end_minutes >= 1440 ? '23:59' : minutesToTime(r.end_minutes),
    summary: r.summary,
    updatedAt: r.updated_at,
  }));
}

export function replaceGoogleBusySlots(input: {
  calendarId: string;
  calendarLabel: string;
  entries: Array<{
    googleEventId: string;
    date: string;
    startMinutes: number;
    endMinutes: number;
    summary: string;
  }>;
  uniqueEventsCount: number;
}): GoogleSyncState {
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM google_busy_slots').run();

    const insertStmt = db.prepare(
      `INSERT INTO google_busy_slots (calendar_id, google_event_id, date, start_minutes, end_minutes, summary, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(calendar_id, google_event_id, date) DO UPDATE SET
         start_minutes = MIN(google_busy_slots.start_minutes, excluded.start_minutes),
         end_minutes = MAX(google_busy_slots.end_minutes, excluded.end_minutes),
         summary = excluded.summary,
         updated_at = excluded.updated_at`
    );

    for (const entry of input.entries) {
      insertStmt.run(
        input.calendarId,
        entry.googleEventId,
        entry.date,
        entry.startMinutes,
        entry.endMinutes,
        entry.summary.slice(0, 140),
        nowIso
      );
    }

    db.prepare(
      `UPDATE google_sync_state
       SET calendar_id = ?, calendar_label = ?, last_pulled_at = ?, imported_events_count = ?
       WHERE id = 1`
    ).run(
      input.calendarId,
      input.calendarLabel.slice(0, 120),
      nowIso,
      input.uniqueEventsCount
    );

    db.exec('COMMIT');
    return getGoogleSyncState();
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function clearGoogleBusySlots(): GoogleSyncState {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM google_busy_slots').run();
    db.prepare(
      `UPDATE google_sync_state
       SET last_pulled_at = NULL, imported_events_count = 0
       WHERE id = 1`
    ).run();
    db.exec('COMMIT');
    return getGoogleSyncState();
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
