/**
 * Photo gate. No album, title or photo is shown without sign-in.
 *
 * - Album of an event that requires sign-in (config.access.required): people who proved who they are
 *   at that event's gate (photo cookie `ep_<event slug>`, or the event password), HMAC-signed by
 *   creator-portal/lib/eventAccess.ts with the shared SUPABASE_SERVICE_ROLE_KEY (the gallery is proxied
 *   under the event's own host at /gallery, so the cookies arrive here), or whose proven email is on
 *   the event's allowlist.
 * - Album that names a registration list (settings.registration_list): people registered there, by proven
 *   email, and an admin.
 * - Album marked private with neither: a cloudpeers admin only. Nothing else says who may see it.
 * - Album of any other event: its host, people who RSVP'd going or maybe (and were approved, where the host
 *   approves guests), and an admin.
 * - Album with no event that is not private: anyone signed in to the gallery.
 *
 * Sign-up does not prove an address, so an email counts only when this session's sign-in did
 * (magic link or Google).
 */

import crypto from 'crypto'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { supabaseAdmin, noStoreFetch } from '@/lib/supabase'

export type AlbumGate = { ok: true } | { ok: false; signInUrl: string }

function verifyToken(token: string | undefined, eventSlug: string, message: (who: string) => string): string | null {
  try {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    if (!secret || !token) return null
    const { e, id, mac } = JSON.parse(Buffer.from(token, 'base64url').toString())
    if (id !== eventSlug || typeof e !== 'string' || typeof mac !== 'string') return null
    const a = Buffer.from(mac)
    const b = Buffer.from(crypto.createHmac('sha256', secret).update(message(e)).digest('hex'))
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? e : null
  } catch {
    return null
  }
}

/** The photo cookie, or an event-password entry. An email typed at the event's gate is neither. */
function eventPhotoProof(photoCookie: string | undefined, accessCookie: string | undefined, slug: string): boolean {
  return (
    verifyToken(photoCookie, slug, (e) => `photos|${e}|${slug}`) !== null ||
    verifyToken(accessCookie, slug, (e) => `${e}|${slug}`) === 'password-guest'
  )
}

function isEmailAllowed(email: string, event: { host_email?: string | null; config?: any }): boolean {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return false
  if (event.host_email && normalized === event.host_email.trim().toLowerCase()) return true
  const allowed: unknown[] = Array.isArray(event.config?.access?.allowedEmails) ? event.config.access.allowedEmails : []
  return allowed.some((a) => typeof a === 'string' && a.trim().toLowerCase() === normalized)
}

async function gallerySession() {
  const store = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: noStoreFetch },
      cookies: { get: (name: string) => store.get(name)?.value, set() {}, remove() {} },
    }
  )
}

const PROVES_EMAIL = new Set(['otp', 'magiclink', 'oauth'])

/** The signed-in person's email, when this sign-in proved they hold it. */
async function provenUser(): Promise<{ email: string; name: string | null } | null> {
  try {
    const supabase = await gallerySession()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user?.email) return null
    // Safe to decode: getUser() has just had the server verify this token.
    const { data: { session } } = await supabase.auth.getSession()
    const claims = JSON.parse(Buffer.from((session?.access_token || '').split('.')[1] || '', 'base64url').toString())
    const methods: unknown[] = Array.isArray(claims.amr) ? claims.amr.map((m: any) => (typeof m === 'string' ? m : m?.method)) : []
    if (!methods.some((m) => typeof m === 'string' && PROVES_EMAIL.has(m))) return null
    const name = user.user_metadata?.full_name
    return { email: user.email, name: typeof name === 'string' && name ? name : null }
  } catch {
    return null
  }
}

async function provenEmail(): Promise<string | null> {
  return (await provenUser())?.email ?? null
}

/** The person signed in to the gallery, when their email is proven. */
export const signedInPerson = () => provenUser()

/** Signed in to the gallery with a proven email. Any failure is a no. */
export async function isSignedIn(): Promise<boolean> {
  return (await provenEmail()) !== null
}

/** The admin role, asked as the signed-in person. Any failure is a no. */
async function gallerySessionIsAdmin(): Promise<boolean> {
  try {
    const supabase = await gallerySession()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return false
    const { data, error: rpcError } = await supabase.rpc('is_admin')
    return !rpcError && data === true
  } catch {
    return false
  }
}

const GALLERY_HOME = 'https://events.cloudpeers.com/gallery'

/** ilike is for case only: \, % and _ are its wildcards, so escape them. Callers still compare the answer exactly. */
const likeExactly = (email: string) => email.replace(/[\\%_]/g, '\\$&')

/** RSVP'd going or maybe, and approved where the host approves guests. Any failure is a no. */
async function hasRsvp(email: string, eventRowId: string): Promise<boolean> {
  const wanted = email.trim().toLowerCase()
  const { data, error } = await supabaseAdmin
    .from('rsvp_responses')
    .select('guest_email, status, requires_approval, approved_at, decline_reason')
    .eq('event_id', eventRowId)
    .ilike('guest_email', likeExactly(wanted))
    .limit(5)
  return !error && (data ?? []).some((r) =>
    typeof r.guest_email === 'string' && r.guest_email.trim().toLowerCase() === wanted &&
    (r.status === 'going' || r.status === 'maybe') &&
    // Same rule as creator-portal/lib/rsvpApproval.ts.
    (!r.requires_approval || (!!r.approved_at && !r.decline_reason)))
}

/** Is this proven email on the registration list? Any failure is a no. */
async function isRegistered(email: string, list: string): Promise<boolean> {
  const wanted = email.trim().toLowerCase()
  const { data, error } = await supabaseAdmin
    .from('events_registrations')
    .select('email')
    .eq('event_name', list)
    .ilike('email', likeExactly(wanted))
    .limit(5)
  return !error && (data ?? []).some((r) => typeof r.email === 'string' && r.email.trim().toLowerCase() === wanted)
}

async function openEventAlbum(albumId: string, eventRowId: string, hostEmail: string | null): Promise<AlbumGate> {
  const email = await provenEmail()
  const isHost = !!email && !!hostEmail && email.trim().toLowerCase() === hostEmail.trim().toLowerCase()
  if (isHost || (email && (await hasRsvp(email, eventRowId))) || (await gallerySessionIsAdmin())) return { ok: true }
  return { ok: false, signInUrl: email ? GALLERY_HOME : `${GALLERY_HOME}/login?albumId=${encodeURIComponent(albumId)}` }
}

async function ungatedAlbum(albumId: string, isPrivate: boolean, list: string | null): Promise<AlbumGate> {
  if (list) {
    const email = await provenEmail()
    if ((email && (await isRegistered(email, list))) || (await gallerySessionIsAdmin())) return { ok: true }
    // Signed in but not on the list: home, so the sign-in page is not a loop.
    return { ok: false, signInUrl: email ? GALLERY_HOME : `${GALLERY_HOME}/login?albumId=${encodeURIComponent(albumId)}` }
  }
  if (isPrivate) return (await gallerySessionIsAdmin()) ? { ok: true } : { ok: false, signInUrl: GALLERY_HOME }
  if (await isSignedIn()) return { ok: true }
  return { ok: false, signInUrl: `${GALLERY_HOME}/login?albumId=${encodeURIComponent(albumId)}` }
}

/** Fails closed: if the album's event can't be read, access is denied. */
export async function checkAlbumAccess(albumId: string): Promise<AlbumGate> {
  const { data: album, error: albumError } = await supabaseAdmin
    .from('albums').select('event_id, is_private, settings').eq('id', albumId).maybeSingle()
  if (albumError) return { ok: false, signInUrl: 'https://events.cloudpeers.com/' }
  if (!album) return { ok: true } // the route answers 404
  const isPrivate = album.is_private !== false
  const named = album.settings?.registration_list
  const list = typeof named === 'string' && named ? named : null
  if (!album.event_id) return ungatedAlbum(albumId, isPrivate, list)

  const { data: event, error: eventError } = await supabaseAdmin
    .from('events').select('event_id, host_email, config').eq('id', album.event_id).maybeSingle()
  if (eventError) return { ok: false, signInUrl: 'https://events.cloudpeers.com/' }
  if (!event) return ungatedAlbum(albumId, isPrivate, list)
  if (event.config?.access?.required !== true) return list ? ungatedAlbum(albumId, isPrivate, list) : openEventAlbum(albumId, album.event_id, event.host_email)

  const slug: string = event.event_id
  const customDomain = typeof event.config?.customDomain === 'string' ? event.config.customDomain : null
  const signInUrl = customDomain
    ? `https://${customDomain}/?photos=${encodeURIComponent(albumId)}`
    : `https://events.cloudpeers.com/e/${encodeURIComponent(slug)}?photos=${encodeURIComponent(albumId)}`

  const store = await cookies()
  if (eventPhotoProof(store.get(`ep_${slug}`)?.value, store.get(`ea_${slug}`)?.value, slug)) return { ok: true }

  const email = await provenEmail()
  if (email && isEmailAllowed(email, event)) return { ok: true }

  return { ok: false, signInUrl }
}

/** Same check, for an asset's album. Unknown assets pass through (route 404s). */
export async function checkAssetAccess(assetId: string): Promise<AlbumGate> {
  const { data: asset, error } = await supabaseAdmin.from('assets').select('album_id').eq('id', assetId).maybeSingle()
  if (error) return { ok: false, signInUrl: GALLERY_HOME }
  if (!asset?.album_id) return { ok: true } // the route answers 404
  return checkAlbumAccess(asset.album_id)
}

/** The albums this visitor may open, in the order given. */
export async function onlyAccessible<T extends { id: string }>(albums: T[]): Promise<T[]> {
  const gates = await Promise.all(albums.map((a) => checkAlbumAccess(a.id)))
  return albums.filter((_, i) => gates[i].ok)
}

/**
 * Who may add to this album: someone who may open it and whose email is proven, by the gallery's sign-in or by
 * Google at the event's gate. An event-password guest can look but has no identity to credit.
 */
export async function albumContributor(albumId: string): Promise<{ email: string; name: string | null } | null> {
  const { data: album, error } = await supabaseAdmin.from('albums').select('event_id').eq('id', albumId).maybeSingle()
  if (error || !album || !(await checkAlbumAccess(albumId)).ok) return null
  const user = await provenUser()
  if (user) return user
  if (!album.event_id) return null
  const { data: event } = await supabaseAdmin.from('events').select('event_id').eq('id', album.event_id).maybeSingle()
  if (!event?.event_id) return null
  const slug: string = event.event_id
  const email = verifyToken((await cookies()).get(`ep_${slug}`)?.value, slug, (e) => `photos|${e}|${slug}`)
  return email && email.includes('@') ? { email, name: null } : null
}

const TICKET_TTL_S = 60 * 60

const ticketMac = (message: string) =>
  crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || '').update(`upload|${message}`).digest('hex')

/** Ties an upload the gallery issued to one album and one person, so confirm can't be given someone else's photo id. */
export function signUploadTicket(albumId: string, providerId: string, email: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + TICKET_TTL_S
  return `${exp}.${ticketMac(`${albumId}|${providerId}|${email}|${exp}`)}`
}

export function verifyUploadTicket(ticket: unknown, albumId: string, providerId: string, email: string, now = Date.now()): boolean {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || typeof ticket !== 'string') return false
  const [exp, mac = ''] = ticket.split('.')
  if (!(Number(exp) > now / 1000)) return false
  const a = Buffer.from(mac)
  const b = Buffer.from(ticketMac(`${albumId}|${providerId}|${email}|${exp}`))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
