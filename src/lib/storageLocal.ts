import type { RecentEventEntry } from '../types';

const RECENT_EVENTS_KEY = 'flick_recent_events_v1';
const GUEST_NAME_KEY = 'flick_guest_name_v1';
const THEME_KEY = 'flick_theme_v2';

export type ThemeMode = 'light' | 'dark';

export function getStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function setStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredGuestName(): string {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredGuestName(name: string): void {
  try {
    localStorage.setItem(GUEST_NAME_KEY, name);
  } catch {
    // Ignore storage errors
  }
}

export function getRecentEvents(): RecentEventEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentEventEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 16);
  } catch {
    return [];
  }
}

export function saveRecentEvent(entry: RecentEventEntry): void {
  try {
    const existing = getRecentEvents().filter((item) => item.id !== entry.id);
    const updated = [entry, ...existing].slice(0, 16);
    localStorage.setItem(RECENT_EVENTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function removeRecentEvent(eventId: string): void {
  try {
    const updated = getRecentEvents().filter((item) => item.id !== eventId);
    localStorage.setItem(RECENT_EVENTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Extracts a 6-10 character uppercase event join code from either a direct code
 * (e.g., "WK94MP") or a full QR/invite URL (e.g., "https://.../?event=WK94MP").
 */
export function extractEventCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  if (trimmed.includes('://') || trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('/')) {
    try {
      const normalized = trimmed.startsWith('http')
        ? trimmed
        : `https://flick.local/${trimmed.replace(/^\/+/, '')}`;
      const url = new URL(normalized);
      const paramCode =
        url.searchParams.get('event') ||
        url.searchParams.get('join') ||
        url.searchParams.get('code');
      if (paramCode) {
        return paramCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      }
      if (url.hash) {
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
        const hashCode =
          hashParams.get('event') ||
          hashParams.get('join') ||
          hashParams.get('code');
        if (hashCode) {
          return hashCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        }
      }
      const segments = url.pathname.split('/').filter(Boolean);
      const lastSeg = segments[segments.length - 1];
      if (lastSeg) {
        return lastSeg.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      }
    } catch {
      // Fallback to direct pattern
    }
  }

  return trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
