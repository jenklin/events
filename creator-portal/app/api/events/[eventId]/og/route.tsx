/**
 * GET /api/events/[eventId]/og
 *
 * 1200×630 link-preview card (og:image) for white-label events, so WhatsApp,
 * KakaoTalk, LINE and iMessage show the event itself rather than falling back
 * to a favicon. Data-driven: title (emoji rendered via twemoji), event date in
 * config.locale, branding.colors, and config.customDomain as the footer.
 *
 * Text stays Latin/emoji only: the built-in OG font has no Hangul/CJK glyphs,
 * and fetching one at request time would add an external dependency.
 */

import { ImageResponse } from 'next/og';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, props: { params: Promise<{ eventId: string }> }) {
  const params = await props.params;
  const { data: event } = await getSupabaseAdmin()
    .from('events')
    .select('title, event_date, branding, config')
    .eq('event_id', params.eventId)
    .single();

  if (!event) return new Response('Not found', { status: 404 });

  const title = String(event.title || '').replace(/\s*\n\s*/g, ' ').trim();
  const colors = event.branding?.colors || {};
  const primary: string = colors.primary || '#8b5cf6';
  const secondary: string = colors.secondary || primary;
  const accent: string = colors.accent || '#ffffff';

  // Date-only values parse as a local calendar date (same rule as the page).
  let dateLine = '';
  if (typeof event.event_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(event.event_date)) {
    const d = new Date(`${event.event_date.slice(0, 10)}T00:00:00`);
    if (!isNaN(d.getTime())) {
      dateLine = d.toLocaleDateString(event.config?.locale || 'en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      });
    }
  }
  const footer: string = typeof event.config?.customDomain === 'string' ? event.config.customDomain : '';

  const res = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: '#0b0a14',
          color: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', height: 18 }}>
          <div style={{ flex: 1, background: primary }} />
          <div style={{ flex: 1, background: secondary }} />
          <div style={{ flex: 1, background: accent }} />
        </div>
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 80px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: title.length > 24 ? 84 : 112, fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
          {dateLine && (
            <div style={{ marginTop: 36, fontSize: 44, color: accent }}>{dateLine}</div>
          )}
        </div>
        {footer && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 44, fontSize: 32, color: '#9ca3af' }}>
            {footer}
          </div>
        )}
      </div>
    ),
    { width: 1200, height: 630, emoji: 'twemoji' }
  );
  res.headers.set('Cache-Control', 'public, max-age=3600');
  return res;
}
