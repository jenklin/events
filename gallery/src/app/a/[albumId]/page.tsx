import AlbumViewer from '@/components/AlbumViewer'
export default async function AlbumPage(props: { params: Promise<{ albumId: string }> }) {
  const params = await props.params;
  return <AlbumViewer albumId={params.albumId} />
}
