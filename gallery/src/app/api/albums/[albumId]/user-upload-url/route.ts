import { NextResponse } from 'next/server'
import { cfImagesCreateDirectUpload } from '@/lib/cf'
import { albumContributor, signUploadTicket } from '@/lib/eventGate'

// A guest's photo: a one-time Cloudflare upload address, with a ticket the confirm step checks.
export async function POST(req: Request, props: { params: Promise<{ albumId: string }> }) {
  const params = await props.params
  const who = await albumContributor(params.albumId)
  if (!who) return NextResponse.json({ error: 'Sign in with Google to add photos' }, { status: 403 })
  try {
    const { type, filename } = await req.json()
    if (type !== 'image' || typeof filename !== 'string' || !filename) {
      return NextResponse.json({ error: 'Only images can be added' }, { status: 400 })
    }
    const res = await cfImagesCreateDirectUpload(filename)
    return NextResponse.json({
      provider: 'cloudflare-images',
      upload_url: res.uploadURL,
      provider_id: res.id,
      ticket: signUploadTicket(params.albumId, res.id, who.email),
    })
  } catch (error) {
    console.error('User upload URL error:', error)
    return NextResponse.json({ error: 'Failed to create upload URL' }, { status: 500 })
  }
}
