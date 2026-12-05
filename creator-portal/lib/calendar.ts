/**
 * "Add to calendar" for event pages: an iCalendar (.ics) file for Apple /
 * Outlook / most phones, and a Google Calendar template link. Pure functions —
 * everything comes from the event row (title, date, times, timezone, location,
 * config.additional.schedule), nothing is hardcoded per event.
 */

export interface CalendarScheduleItem {
  time?: string;
  title?: string;
}

export interface CalendarEventInput {
  /** Stable id (event UUID) so re-downloading updates rather than duplicates. */
  uid: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM or HH:MM:SS; absent → all-day event. */
  startTime?: string | null;
  endTime?: string | null;
  /** IANA zone, e.g. Asia/Seoul. Defaults to UTC. */
  timezone?: string | null;
  location?: string | null;
  schedule?: CalendarScheduleItem[] | null;
  /** Link back to the invitation. */
  url?: string | null;
}

/** Minutes the zone is ahead of UTC at the given instant. */
function zoneOffsetMinutes(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return Math.round((asUtc - utcMs) / 60000);
}

/** Wall-clock date + time in an IANA zone → UTC Date. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm, ss] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh || 0, mm || 0, ss || 0);
  let utc = wall - zoneOffsetMinutes(wall, timeZone) * 60000;
  // Second pass settles instants near a DST change.
  utc = wall - zoneOffsetMinutes(utc, timeZone) * 60000;
  return new Date(utc);
}

const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsDate = (date: string) => date.replace(/-/g, '');

function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Start/end in the two formats calendars want; all-day when no start time. */
function span(e: CalendarEventInput): { allDay: boolean; start: string; end: string } {
  if (!e.startTime) {
    return { allDay: true, start: icsDate(e.date), end: icsDate(nextDay(e.date)) };
  }
  const tz = e.timezone || 'UTC';
  const start = zonedToUtc(e.date, e.startTime, tz);
  let end = e.endTime ? zonedToUtc(e.date, e.endTime, tz) : new Date(start.getTime() + 2 * 3600000);
  // An end time earlier than the start runs past midnight.
  if (end <= start) end = new Date(end.getTime() + 24 * 3600000);
  return { allDay: false, start: icsUtc(start), end: icsUtc(end) };
}

/** Plain-text body: the day's schedule (times + titles) and the invitation link. */
export function calendarDescription(e: CalendarEventInput): string {
  const lines = (e.schedule || [])
    .filter((s) => s && (s.time || s.title))
    .map((s) => [s.time, s.title].filter(Boolean).join(' · ').replace(/\*\*/g, ''));
  const parts: string[] = [];
  if (lines.length) parts.push(lines.join('\n'));
  if (e.url) parts.push(`Details & your RSVP: ${e.url}`);
  return parts.join('\n\n');
}

const escapeText = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const utf8 = new TextEncoder();

/** Fold content lines at 75 octets (RFC 5545 §3.1) without splitting a UTF-8 character. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = utf8.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + b > limit) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function buildIcs(e: CalendarEventInput, now: Date = new Date()): string {
  const { allDay, start, end } = span(e);
  const description = calendarDescription(e);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//cloudpeers//events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}@events.cloudpeers.com`,
    `DTSTAMP:${icsUtc(now)}`,
    allDay ? `DTSTART;VALUE=DATE:${start}` : `DTSTART:${start}`,
    allDay ? `DTEND;VALUE=DATE:${end}` : `DTEND:${end}`,
    `SUMMARY:${escapeText(e.title)}`,
    ...(e.location ? [`LOCATION:${escapeText(e.location)}`] : []),
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function googleCalendarUrl(e: CalendarEventInput): string {
  const { start, end } = span(e);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${start}/${end}`,
  });
  const description = calendarDescription(e);
  if (description) params.set('details', description);
  if (e.location) params.set('location', e.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Calendar input from an `events` row. Location: config.calendarLocation when set
 * (e.g. the main venue when the event's location is only a meeting point), else
 * venue name + address. Schedule: config.additional.schedule.
 */
export function calendarInputFromRow(row: any, url: string | null): CalendarEventInput {
  const schedule = row?.config?.additional?.schedule;
  return {
    uid: row.id,
    title: row.title,
    date: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    timezone: row.timezone,
    location:
      (typeof row?.config?.calendarLocation === 'string' && row.config.calendarLocation.trim()) ||
      [row.location_name, row.location_address].filter(Boolean).join(', ') ||
      null,
    schedule: Array.isArray(schedule) ? schedule : null,
    url,
  };
}
