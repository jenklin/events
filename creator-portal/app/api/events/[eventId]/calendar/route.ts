/**
 * GET /api/events/[eventId]/calendar — the event as an .ics file ("Add to
 * calendar" on the event page; Apple Calendar, Outlook and phones open it).
 *
 * Private events (config.access.required) need the same access cookie as the
 * page itself, since the file carries the schedule and location.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { getPublicEventUrl } from '@/lib/eventSchema';
import { accessCookieName, verifyAccessToken } from '@/lib/eventAccess';
import { buildIcs, calendarInputFromRow } from '@/lib/calendar';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, props: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await props.params;
  const { data: event } = await getSupabaseAdmin()
    .from('events')
    .select('*')
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!event || !event.event_date) {
    return NextResponse.json({ error: 'Event not found' }, { status: 404 });
  }

  if (event.config?.access?.required === true) {
    const token = req.cookies.get(accessCookieName(event.event_id))?.value;
    if (!token || !verifyAccessToken(token, event.event_id)) {
      return NextResponse.json({ error: 'Sign in to the invitation first' }, { status: 403 });
    }
  }

  const ics = buildIcs(calendarInputFromRow(event, getPublicEventUrl(event)));
  const filename = (event.event_id.replace(/[^a-z0-9-]/gi, '') || 'event') + '.ics';
  return new NextResponse(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
