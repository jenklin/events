/**
 * Private-event gate for albums.
 *
 * An album linked to an event (albums.event_id → events.id) whose
 * config.access.required is true is only visible to people who passed that
 * event's sign-in: they carry the event's access cookie (`ea_<event slug>`,
 * HMAC-signed by creator-portal/lib/eventAccess.ts with the shared
 * SUPABASE_SERVICE_ROLE_KEY — the gallery is proxied under the event's own
 * host at /gallery, so the cookie arrives here), or they are signed in to the
 * gallery (magic link) with an email on the event's allowlist.
 *
 * Albums with no event, or whose event isn't private, are unaffected.
 */

import crypto from 'crypto'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { supabaseAdmin, noStoreFetch } from '@/lib/supabase'

export type AlbumGate = { ok: true } | { ok: false; signInUrl: string }

function verifyEventAccessToken(token: string, eventSlug: string): string | null {
  try {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    if (!secret) return null
    const { e, id, mac } = JSON.parse(Buffer.from(token, 'base64url').toString())
    if (id !== eventSlug || typeof e !== 'string' || typeof mac !== 'string') return null
    const expected = crypto.createHmac('sha256', secret).update(`${e}|${id}`).digest('hex')
    const a = Buffer.from(mac)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
    return e
  } catch {
    return null
  }
}

function isEmailAllowed(email: string, event: { host_email?: string | null; config?: any }): boolean {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return false
  if (event.host_email && normalized === event.host_email.trim().toLowerCase()) return true
  const allowed: unknown[] = Array.isArray(event.config?.access?.allowedEmails) ? event.config.access.allowedEmails : []
  return allowed.some((a) => typeof a === 'string' && a.trim().toLowerCase() === normalized)
}

async function gallerySessionEmail(): Promise<string | null> {
  try {
    const store = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: { fetch: noStoreFetch },
        cookies: { get: (name: string) => store.get(name)?.value, set() {}, remove() {} },
      }
    )
    const { data: { user } } = await supabase.auth.getUser()
    return user?.email || null
  } catch {
    return null
  }
}

/** Fails closed: if the album's event can't be read, access is denied. */
export async function checkAlbumAccess(albumId: string): Promise<AlbumGate> {
  const { data: album, error: albumError } = await supabaseAdmin
    .from('albums').select('event_id').eq('id', albumId).maybeSingle()
  if (albumError) return { ok: false, signInUrl: 'https://events.cloudpeers.com/' }
  if (!album?.event_id) return { ok: true }

  const { data: event, error: eventError } = await supabaseAdmin
    .from('events').select('event_id, host_email, config').eq('id', album.event_id).maybeSingle()
  if (eventError) return { ok: false, signInUrl: 'https://events.cloudpeers.com/' }
  if (!event || event.config?.access?.required !== true) return { ok: true }

  const slug: string = event.event_id
  const customDomain = typeof event.config?.customDomain === 'string' ? event.config.customDomain : null
  const signInUrl = customDomain
    ? `https://${customDomain}/`
    : `https://events.cloudpeers.com/e/${encodeURIComponent(slug)}`

  const token = (await cookies()).get(`ea_${slug}`)?.value
  if (token && verifyEventAccessToken(token, slug)) return { ok: true }

  const email = await gallerySessionEmail()
  if (email && isEmailAllowed(email, event)) return { ok: true }

  return { ok: false, signInUrl }
}

/** Same check, for an asset's album. Unknown assets pass through (route 404s). */
export async function checkAssetAccess(assetId: string): Promise<AlbumGate> {
  const { data: asset } = await supabaseAdmin.from('assets').select('album_id').eq('id', assetId).maybeSingle()
  if (!asset?.album_id) return { ok: true }
  return checkAlbumAccess(asset.album_id)
}
