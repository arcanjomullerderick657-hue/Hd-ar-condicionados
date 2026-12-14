export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';

export type GoogleSyncStatus =
  | 'not_synced'
  | 'synced'
  | 'needs_removal'
  | 'error';

export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  primary: boolean;
  accessRole: string;
}

export interface GoogleBusyEvent {
  id: number;
  calendarId: string;
  googleEventId: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  startTime: string;
  endTime: string;
  summary: string;
  updatedAt: string;
}

export interface GoogleSyncState {
  calendarId: string;
  calendarLabel: string;
  lastPulledAt: string | null;
  importedEventsCount: number;
}

export interface CalendarSettings {
  startHour: string;
  endHour: string;
  slotDurationMinutes: number;
  slotIntervalMinutes: number;
  maxAdvanceDays: number;
  updatedAt: string;
}

export interface TimeSlotAvailability {
  time: string;
  available: boolean;
  canStartBooking: boolean;
  consecutiveSlots: string[];
  reason?: 'booked' | 'blocked' | 'past' | 'insufficient';
}

export interface AlternativeSuggestion {
  date: string;
  firstStartTime: string;
  consecutiveSlots: string[];
}

export interface DayAvailabilityResponse {
  date: string;
  today: string;
  equipmentCount: number;
  requiredSlots: number;
  isPast: boolean;
  isBeyondWindow: boolean;
  isWeekend: boolean;
  isDayBlocked: boolean;
  blockReason: string | null;
  hasSufficientConsecutive: boolean;
  settings: CalendarSettings;
  slots: TimeSlotAvailability[];
  alternatives: AlternativeSuggestion[];
}

export interface MonthDaySummary {
  date: string;
  status: 'available' | 'full' | 'blocked' | 'weekend' | 'past' | 'beyond';
  availableCount: number;
  availableStartCount: number;
}

export interface MonthAvailabilityResponse {
  year: number;
  month: number;
  today: string;
  equipmentCount: number;
  requiredSlots: number;
  days: MonthDaySummary[];
}

export interface BookingRecord {
  id: number;
  code: string;
  date: string;
  timeSlot: string;
  durationMinutes: number;
  equipmentCount: number;
  slotsCount: number;
  reservedSlots: string[];
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  notes: string;
  status: BookingStatus;
  googleEventId: string | null;
  googleCalendarId: string | null;
  googleSyncedAt: string | null;
  googleSyncStatus: GoogleSyncStatus;
  googleSyncError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicBookingSummary {
  code: string;
  date: string;
  timeSlot: string;
  durationMinutes: number;
  equipmentCount: number;
  slotsCount: number;
  reservedSlots: string[];
  customerName: string;
  customerAddress: string;
  notes: string;
  status: BookingStatus;
  service: string;
}

export interface BlockedSlot {
  id: number;
  date: string;
  timeSlot: string | null;
  reason: string;
  createdAt: string;
}

export interface AdminIndicators {
  total: number;
  confirmed: number;
  pending: number;
  cancelled: number;
  upcoming: number;
}

export interface AdminDashboardResponse {
  indicators: AdminIndicators;
  bookings: BookingRecord[];
  blocks: BlockedSlot[];
  googleBusyEvents: GoogleBusyEvent[];
  googleSyncState: GoogleSyncState;
  settings: CalendarSettings;
  today: string;
}

export interface AdminAuthStatus {
  configured: boolean;
  envConfigured: boolean;
  authenticated: boolean;
  username: string | null;
}
