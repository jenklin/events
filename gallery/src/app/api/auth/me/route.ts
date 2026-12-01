import { NextResponse } from 'next/server'
import { albumContributor, signedInPerson } from '@/lib/eventGate'

export const dynamic = 'force-dynamic'

/** The signed-in person; with ?albumId=, also someone Google-proven at that album's event gate. */
export async function GET(req: Request) {
  const albumId = new URL(req.url).searchParams.get('albumId')
  const who = albumId ? await albumContributor(albumId) : await signedInPerson()
  if (!who) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  return NextResponse.json(who)
}
