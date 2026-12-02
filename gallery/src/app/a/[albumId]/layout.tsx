import { redirect } from 'next/navigation'
import { checkAlbumAccess } from '@/lib/eventGate'

// Albums of private events are only shown to people who passed the event's
// sign-in (see lib/eventGate.ts). Everyone else is sent to the event's own
// sign-in page; once in, the invitation's Gallery link brings them back.
export const dynamic = 'force-dynamic'

export default async function AlbumLayout(
  props: {
    children: React.ReactNode
    params: Promise<{ albumId: string }>
  }
) {
  const params = await props.params;

  const {
    children
  } = props;

  const gate = await checkAlbumAccess(params.albumId)
  if (!gate.ok) redirect(gate.signInUrl)
  return <>{children}</>
}
