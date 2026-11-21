/**
 * ============================================================
 * FILE: client/src/lib/format.ts
 * PURPOSE: Turns dates and money from the server into text people can read.
 * USED BY: the claim wizard now; claim lists, trackers and the dashboard later.
 * HOW IT WORKS (plain English): two small functions. Dates are shown as "18 Nov 2026" and
 *   money as Ghana cedis. Dates use UTC so a date-only value (an incident date) never slips
 *   to the day before in another time zone.
 * RELATED REQUIREMENT: Section 6.1 (consistent display); Goal 2 (accessibility)
 * ============================================================
 */

/** Takes a date or date-time text from the server; returns "18 Nov 2026" (or "" if unreadable). */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Takes an amount (text such as "4500.00" or a number); returns it as cedis, or "" if unreadable. */
export function formatGhs(amount: string | number): string {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(value)) return '';
  return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(value);
}

/** Takes a size in bytes; returns "240 KB" or "1.3 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Takes a date-time from the server; returns "21 Nov 2026, 08:24" in the viewer's own time zone. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
