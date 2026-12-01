import { supabaseAdmin } from '@/lib/supabase'

/** A host who hides platform branding, or uses their own domain, gets their own name on the page: no cloudpeers logo, footer, title or icon. */
export async function albumBrand(albumId: string): Promise<{ whiteLabel: boolean; title: string | null; eventSlug: string | null }> {
  const { data: album } = await supabaseAdmin.from('albums').select('title, event_id').eq('id', albumId).maybeSingle()
  if (!album?.event_id) return { whiteLabel: false, title: album?.title ?? null, eventSlug: null }
  const { data: event } = await supabaseAdmin.from('events').select('event_id, config, branding').eq('id', album.event_id).maybeSingle()
  const domain = event?.config?.customDomain
  const whiteLabel = event?.branding?.hidePlatformBranding === true || (typeof domain === 'string' && domain !== '')
  return { whiteLabel, title: album.title ?? null, eventSlug: event?.event_id ?? null }
}
