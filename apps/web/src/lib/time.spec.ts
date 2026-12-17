import { describe, expect, it } from 'vitest';
import { createFormatter, isValidTimeZone, safeTimeZone, zoneLabel } from './time';

// The owner's test case (P02-06): one instant, read in two zones, plus a separate reschedule.
const KICKOFF = new Date('2026-12-17T21:00:00Z');
const RESCHEDULED = new Date('2026-12-18T19:00:00Z');
const FULL: Intl.DateTimeFormatOptions = { dateStyle: 'full', timeStyle: 'short' };

describe('viewer time zone formatting', () => {
  it('Thursday, 17 December 2026 at 21:00 UTC reads Thursday 23:00 in Cairo', () => {
    expect(createFormatter('Africa/Cairo').dateTime(KICKOFF, FULL)).toBe(
      'Thursday, 17 December 2026 at 23:00 Cairo time',
    );
  });

  it('the same instant reads Friday 00:00 in Istanbul', () => {
    expect(createFormatter('Europe/Istanbul').dateTime(KICKOFF, FULL)).toBe(
      'Friday, 18 December 2026 at 00:00 Istanbul time',
    );
  });

  it('a reschedule to the following day is its own instant in each zone', () => {
    const cairo = createFormatter('Africa/Cairo');
    const istanbul = createFormatter('Europe/Istanbul');
    expect(cairo.dateTime(RESCHEDULED, FULL)).toBe('Friday, 18 December 2026 at 21:00 Cairo time');
    expect(istanbul.dateTime(RESCHEDULED, FULL)).toBe(
      'Friday, 18 December 2026 at 22:00 Istanbul time',
    );
    expect(RESCHEDULED.getTime() - KICKOFF.getTime()).toBe(22 * 3600 * 1000);
  });

  it('date-only output also follows the zone across midnight', () => {
    expect(createFormatter('Africa/Cairo').dateTime(KICKOFF, { dateStyle: 'medium' })).toBe(
      '17 Dec 2026',
    );
    expect(createFormatter('Europe/Istanbul').dateTime(KICKOFF, { dateStyle: 'medium' })).toBe(
      '18 Dec 2026',
    );
  });

  it('UTC (or an unknown zone) keeps the explicit UTC label', () => {
    const d = new Date(Date.UTC(2026, 11, 16, 21, 5));
    expect(createFormatter('UTC').dateTime(d, { dateStyle: 'medium', timeStyle: 'short' })).toBe(
      '16 Dec 2026, 21:05 UTC',
    );
    expect(
      createFormatter('Not/AZone').dateTime(d, { dateStyle: 'medium', timeStyle: 'short' }),
    ).toBe('16 Dec 2026, 21:05 UTC');
  });

  it('accepts only real IANA zones', () => {
    for (const z of ['Africa/Cairo', 'Europe/Istanbul', 'America/Argentina/Buenos_Aires', 'UTC'])
      expect(isValidTimeZone(z)).toBe(true);
    for (const z of ['', 'Mars/Base', '../../etc/passwd', 'Africa/Cairo; Path=/', 'x'.repeat(80)])
      expect(isValidTimeZone(z)).toBe(false);
    expect(safeTimeZone(undefined)).toBe('UTC');
  });

  it('labels a zone by its city', () => {
    expect(zoneLabel('Africa/Cairo')).toBe('Cairo time');
    expect(zoneLabel('America/Argentina/Buenos_Aires')).toBe('Buenos Aires time');
    expect(zoneLabel('UTC')).toBe('UTC');
  });
});
