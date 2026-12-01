import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { checkAlbumAccess } from '@/lib/eventGate'

export async function GET(_: Request, { params }: { params: { uid: string } }) {
  const { data: asset, error } = await supabaseAdmin.from('assets').select('album_id').eq('provider_id', params.uid).limit(1).maybeSingle()
  if (error || !asset?.album_id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!(await checkAlbumAccess(asset.album_id)).ok) return NextResponse.json({ error: 'Sign in to view this video' }, { status: 403 })
  return NextResponse.redirect(`https://videodelivery.net/${params.uid}/manifest/video.m3u8`)
}
