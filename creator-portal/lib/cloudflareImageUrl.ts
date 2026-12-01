// Same rule as gallery/src/lib/cloudflareSignedUrls.ts; cloudflareImageUrl.test.ts holds the two together.
import crypto from 'crypto'

/** How long a photo link works. A page left open longer needs a reload. */
export const PHOTO_LINK_TTL_S = 6 * 60 * 60

/**
 * A Cloudflare Images link that expires. Format: HMAC-SHA256 (hex) over `pathname?query`, with the signature
 * added as `sig` (developers.cloudflare.com/images, "Serve private images", read 2026-12-01).
 * Without a key the link is unsigned: it opens a public image and is refused for a private one.
 */
export function cloudflareImageUrl(
  accountHash: string,
  imageId: string,
  opts: { variant?: string; key?: string; now?: number } = {}
): string {
  const path = `/${accountHash}/${imageId}/${opts.variant || 'public'}`
  const base = `https://imagedelivery.net${path}`
  if (!opts.key) return base
  const query = `exp=${Math.floor((opts.now ?? Date.now()) / 1000) + PHOTO_LINK_TTL_S}`
  const sig = crypto.createHmac('sha256', opts.key).update(`${path}?${query}`).digest('hex')
  return `${base}?${query}&sig=${sig}`
}
