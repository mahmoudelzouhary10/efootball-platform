/**
 * Dates and times (O-103): en-GB, 24-hour clock, shown in the viewer's time zone.
 *
 * Every timestamp is a full UTC instant (an ISO string from the API). Only the display is
 * local. A time of day always carries its zone ("23:00 Cairo time", or "21:00 UTC" when the
 * zone is UTC or unknown), so nobody misreads a deadline.
 */
export interface Formatter {
  /** The zone this formatter renders in, e.g. "Africa/Cairo" or "UTC". */
  readonly timeZone: string;
  dateTime(date: Date | number, options?: Intl.DateTimeFormatOptions): string;
}

/** Functional cookie holding the browser's IANA time zone (no personal data beyond a region). */
export const TZ_COOKIE = 'efp_tz';

const ZONE_SHAPE = /^(UTC|[A-Za-z]+(?:\/[A-Za-z0-9_+-]+){1,2})$/;

/** True for a real IANA zone name. Anything else (missing, malformed, unknown) is rejected. */
export function isValidTimeZone(zone: string | null | undefined): zone is string {
  if (!zone || zone.length > 64 || !ZONE_SHAPE.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function safeTimeZone(zone: string | null | undefined): string {
  return isValidTimeZone(zone) ? zone : 'UTC';
}

/** "UTC", or the city of the zone: "Africa/Cairo" → "Cairo time". */
export function zoneLabel(zone: string): string {
  if (zone === 'UTC' || zone === 'Etc/UTC') return 'UTC';
  const city = zone.split('/').pop()!.replaceAll('_', ' ');
  return `${city} time`;
}

function hasTime(o: Intl.DateTimeFormatOptions) {
  return Boolean(o.timeStyle || o.hour || o.minute);
}

export function createFormatter(zone: string): Formatter {
  const timeZone = safeTimeZone(zone);
  return {
    timeZone,
    dateTime(date, options = { dateStyle: 'medium' }) {
      const withTime = hasTime(options);
      const text = new Intl.DateTimeFormat('en-GB', {
        ...options,
        hourCycle: withTime ? 'h23' : undefined,
        timeZone,
      }).format(date);
      return withTime ? `${text} ${zoneLabel(timeZone)}` : text;
    },
  };
}
