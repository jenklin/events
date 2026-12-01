import type { Metadata } from 'next'
import AlbumViewer from '@/components/AlbumViewer'
import { albumBrand } from '@/lib/albumBrand'
import { checkAlbumAccess } from '@/lib/eventGate'

type Props = { params: Promise<{ albumId: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  // The title and icon are only for someone who may open the album.
  if (!(await checkAlbumAccess(params.albumId)).ok) return {}
  const { whiteLabel, title, eventSlug } = await albumBrand(params.albumId)
  if (!whiteLabel || !eventSlug) return {}
  const icon = (size: number) => `/api/events/${encodeURIComponent(eventSlug)}/icon?size=${size}`
  return { title: title || 'Photos', description: 'Event photos', icons: { icon: icon(32), apple: icon(180) } }
}

export default async function AlbumPage(props: Props) {
  const params = await props.params
  const { whiteLabel } = await albumBrand(params.albumId)
  return <AlbumViewer albumId={params.albumId} whiteLabel={whiteLabel} />
}
