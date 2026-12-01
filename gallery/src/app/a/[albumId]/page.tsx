import type { Metadata } from 'next'
import AlbumViewer from '@/components/AlbumViewer'
import { albumBrand } from '@/lib/albumBrand'
import { checkAlbumAccess } from '@/lib/eventGate'

export async function generateMetadata({ params }: { params: { albumId: string } }): Promise<Metadata> {
  // The title and icon are only for someone who may open the album.
  if (!(await checkAlbumAccess(params.albumId)).ok) return {}
  const { whiteLabel, title, eventSlug } = await albumBrand(params.albumId)
  if (!whiteLabel || !eventSlug) return {}
  const icon = (size: number) => `/api/events/${encodeURIComponent(eventSlug)}/icon?size=${size}`
  return { title: title || 'Photos', description: 'Event photos', icons: { icon: icon(32), apple: icon(180) } }
}

export default async function AlbumPage({ params }: { params: { albumId: string } }) {
  const { whiteLabel } = await albumBrand(params.albumId)
  return <AlbumViewer albumId={params.albumId} whiteLabel={whiteLabel} />
}
