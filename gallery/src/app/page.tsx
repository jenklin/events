import Link from 'next/link'
import { supabaseAdmin } from '@/lib/supabase'
import { getAssetUrl } from '@/lib/photoUrl'
import { isSignedIn, onlyAccessible } from '@/lib/eventGate'

// Always render fresh so newly created event galleries show up immediately.
export const dynamic = 'force-dynamic'

type Album = {
  id: string
  title: string
  description: string | null
  is_private: boolean
  event_id: string | null
  created_at: string
}

/**
 * Gallery index — events.cloudpeers.com/gallery
 * Lists the albums this visitor may open. Signed out: none, with a link to sign in.
 */
export default async function GalleryIndex() {
  const { data: albumRows } = await supabaseAdmin
    .from('albums')
    .select('id,title,description,is_private,event_id,created_at')
    .order('created_at', { ascending: false })
  const albums = await onlyAccessible((albumRows ?? []) as Album[])
  const signedIn = albums.length > 0 || (await isSignedIn())

  // Resolve linked events (no FK embedding — albums.event_id has no constraint).
  const eventIds = Array.from(new Set(albums.map(a => a.event_id).filter(Boolean))) as string[]
  const eventsById: Record<string, { title: string | null }> = {}
  if (eventIds.length) {
    const { data: events } = await supabaseAdmin
      .from('events')
      .select('id,title')
      .in('id', eventIds)
    for (const e of events ?? []) eventsById[e.id] = { title: e.title }
  }

  // Per-album photo count + a cover (first asset). One pass over assets.
  const { data: assetRows } = await supabaseAdmin
    .from('assets')
    .select('album_id,provider,provider_id,type,created_at')
    .in('album_id', albums.map(a => a.id))
    .order('created_at', { ascending: true })
  const counts: Record<string, number> = {}
  const firstAsset: Record<string, any> = {}
  for (const a of assetRows ?? []) {
    counts[a.album_id] = (counts[a.album_id] ?? 0) + 1
    if (!firstAsset[a.album_id]) firstAsset[a.album_id] = a
  }
  const coverUrl: Record<string, string> = {}
  await Promise.all(
    Object.entries(firstAsset).map(async ([albumId, a]) => {
      if (a?.type === 'image') {
        try { coverUrl[albumId] = await getAssetUrl(a) } catch {}
      }
    })
  )

  return (
    <div>
      <header className="mb-8">
        <h1 className="text-3xl font-semibold text-white">Event Galleries</h1>
        <p className="text-paradigm-muted mt-1">
          Photos from events. Select a gallery to view.
        </p>
      </header>

      {albums.length === 0 ? (
        <div className="rounded-2xl bg-paradigm-panel p-10 text-center text-paradigm-muted">
          {signedIn ? (
            'No galleries here for this account.'
          ) : (
            <>
              Photos are private.{' '}
              <Link href="/login" className="text-paradigm-purple-light hover:text-paradigm-purple font-medium">Sign in</Link>
              {' '}to see galleries you can open, or use the link in your event invitation.
            </>
          )}
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {albums.map(album => {
            const event = album.event_id ? eventsById[album.event_id] : null
            const count = counts[album.id] ?? 0
            const cover = coverUrl[album.id]
            return (
              <Link
                key={album.id}
                href={`/a/${album.id}`}
                className="group rounded-2xl overflow-hidden bg-paradigm-panel border border-white/5 hover:border-paradigm-purple/50 transition-colors"
              >
                <div className="aspect-[16/10] bg-paradigm-deep-black overflow-hidden">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
                  ) : (
                    <div className="h-full w-full grid place-items-center text-paradigm-muted text-sm">
                      {count > 0 ? 'Photos' : 'No photos yet'}
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-white leading-tight">{album.title}</h2>
                  </div>
                  <p className="text-sm text-paradigm-muted mt-1">
                    {event?.title ? event.title : album.event_id ? 'Linked event' : 'Standalone gallery'}
                    {' · '}{count} photo{count === 1 ? '' : 's'}
                  </p>
                </div>
              </Link>
            )
          })}
        </section>
      )}
    </div>
  )
}
