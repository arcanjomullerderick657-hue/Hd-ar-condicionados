export interface StoredRecentBooking {
  code: string;
  date: string;
  timeSlot: string;
  equipmentCount: number;
}

const STORAGE_KEY = 'hd_ar_recent_bookings';
const MAX_ITEMS = 5;

export function getRecentBookings(): StoredRecentBooking[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredRecentBooking =>
        Boolean(item) &&
        typeof item.code === 'string' &&
        typeof item.date === 'string' &&
        typeof item.timeSlot === 'string'
    );
  } catch {
    return [];
  }
}

export function saveRecentBooking(entry: StoredRecentBooking): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getRecentBookings().filter((b) => b.code !== entry.code);
    const updated = [entry, ...existing].slice(0, MAX_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignora caso localStorage esteja bloqueado
  }
}

export function removeRecentBookingCode(code: string): void {
  if (typeof window === 'undefined') return;
  try {
    const updated = getRecentBookings().filter((b) => b.code !== code);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignora erro de storage
  }
}
