/**
 * Photo gate. No album, title or photo is shown without sign-in.
 *
 * - Album of an event that requires sign-in (config.access.required): people who proved who they are
 *   at that event's gate (photo cookie `ep_<event slug>`, or the event password), HMAC-signed by
 *   creator-portal/lib/eventAccess.ts with the shared SUPABASE_SERVICE_ROLE_KEY (the gallery is proxied
 *   under the event's own host at /gallery, so the cookies arrive here), or whose proven email is on
 *   the event's allowlist.
 * - Album marked private with no such event: a cloudpeers admin only. Nothing else says who may see it.
 * - Any other album: anyone signed in to the gallery.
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

async function ungatedAlbum(albumId: string, isPrivate: boolean): Promise<AlbumGate> {
  if (isPrivate) return (await gallerySessionIsAdmin()) ? { ok: true } : { ok: false, signInUrl: GALLERY_HOME }
  if (await isSignedIn()) return { ok: true }
  return { ok: false, signInUrl: `${GALLERY_HOME}/login?albumId=${encodeURIComponent(albumId)}` }
}

/** Fails closed: if the album's event can't be read, access is denied. */
export async function checkAlbumAccess(albumId: string): Promise<AlbumGate> {
  const { data: album, error: albumError } = await supabaseAdmin
    .from('albums').select('event_id, is_private').eq('id', albumId).maybeSingle()
  if (albumError) return { ok: false, signInUrl: 'https://events.cloudpeers.com/' }
  if (!album) return { ok: true } // the route answers 404
  const isPrivate = album.is_private !== false
  if (!album.event_id) return ungatedAlbum(albumId, isPrivate)

  const { data: event, error: eventError } = await supabaseAdmin
    .from('events').select('event_id, host_email, config').eq('id', album.event_id).maybeSingle()
  if (eventError) return { ok: false, signInUrl: 'https://events.cloudpeers.com/' }
  if (!event || event.config?.access?.required !== true) return ungatedAlbum(albumId, isPrivate)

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
