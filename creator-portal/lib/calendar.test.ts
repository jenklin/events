// Run: npx tsx creator-portal/lib/calendar.test.ts
import { buildIcs, googleCalendarUrl, zonedToUtc, calendarInputFromRow } from './calendar';

let failed = 0;
const ok = (c: boolean, m: string) => { if (!c) { failed++; console.error('FAIL', m); } };

ok(zonedToUtc('2026-12-25', '11:00:00', 'Asia/Seoul').toISOString() === '2026-12-25T02:00:00.000Z', 'Seoul 11:00 = 02:00Z');
ok(zonedToUtc('2026-07-04', '18:30', 'America/Los_Angeles').toISOString() === '2026-07-05T01:30:00.000Z', 'LA summer (PDT)');
ok(zonedToUtc('2026-12-04', '18:30', 'America/Los_Angeles').toISOString() === '2026-12-05T02:30:00.000Z', 'LA winter (PST)');

const row = {
  id: '6dd9a988-d488-4a3d-a4cb-d9b76813a5fc', title: '🎄 Seoul 2026 🥂', event_date: '2026-12-25',
  start_time: '11:00:00', end_time: '21:00:00', timezone: 'Asia/Seoul',
  location_name: 'Courtyard, Seoul', location_address: '10 Magokjungang 12-ro · 서울특별시 강서구 마곡중앙12로 10',
  config: { additional: { schedule: [{ time: '11:00 AM', title: 'Lunch at **Hunjanggol (훈장골)**' }, { time: '6:30 PM', title: 'Karaoke; TBC' }] } },
};
const input = calendarInputFromRow(row, 'https://sunnymax.live');
const ics = buildIcs(input, new Date('2026-12-05T00:00:00Z'));
const lines = ics.split('\r\n');
ok(ics.includes('DTSTART:20261225T020000Z') && ics.includes('DTEND:20261225T120000Z'), 'UTC start/end');
ok(ics.includes('UID:6dd9a988-d488-4a3d-a4cb-d9b76813a5fc@events.cloudpeers.com'), 'stable UID');
ok(lines.every((l) => new TextEncoder().encode(l).length <= 75), 'lines folded to 75 octets');
const unfolded = ics.replace(/\r\n /g, '');
ok(unfolded.includes('LOCATION:Courtyard\\, Seoul\\, 10 Magokjungang 12-ro · 서울특별시 강서구 마곡중앙12로 10'), 'location escaped, UTF-8 intact');
ok(unfolded.includes('11:00 AM · Lunch at Hunjanggol (훈장골)\\n6:30 PM · Karaoke\\; TBC'), 'schedule in description, ** stripped');
ok(unfolded.includes('Details & your RSVP: https://sunnymax.live'), 'link back');

const g = new URL(googleCalendarUrl(input));
ok(g.searchParams.get('dates') === '20261225T020000Z/20261225T120000Z' && g.searchParams.get('text') === '🎄 Seoul 2026 🥂', 'google link');

const allDay = buildIcs({ uid: 'x', title: 'T', date: '2026-12-31' });
ok(allDay.includes('DTSTART;VALUE=DATE:20261231') && allDay.includes('DTEND;VALUE=DATE:20270101'), 'all-day across year end');
const overnight = buildIcs({ uid: 'x', title: 'T', date: '2026-12-31', startTime: '22:00', endTime: '02:00', timezone: 'UTC' });
ok(overnight.includes('DTEND:20270101T020000Z'), 'end past midnight');

const override = calendarInputFromRow({ ...row, config: { ...row.config, calendarLocation: 'Hunjanggol, Seoul' } }, null);
ok(override.location === 'Hunjanggol, Seoul', 'config.calendarLocation overrides venue');

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log('calendar: all passed');
