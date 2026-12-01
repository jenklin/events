import { NextResponse } from 'next/server'
import { albumContributor, checkAssetAccess } from '@/lib/eventGate'
import { supabaseAdmin } from '@/lib/supabase'

export async function GET(_: Request, props: { params: Promise<{ assetId: string }> }) {
  const params = await props.params;
  if (!(await checkAssetAccess(params.assetId)).ok) return NextResponse.json({ error: 'Sign in to the event to view this album' }, { status: 403 })
  const { data: asset } = await supabaseAdmin.from('assets').select('album_id').eq('id', params.assetId).single()
  if (!asset) return NextResponse.json({ error: 'Asset not found' }, { status: 404 })
  // Allow reading comments without authentication (anyone who can view the album can read comments)
  const { data, error } = await supabaseAdmin.from('comments')
    .select('id,body,author_name,created_at,parent_id,markers,mentions')
    .eq('asset_id', params.assetId).order('created_at', { ascending: true })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ items: data ?? [] })
}

export async function POST(req: Request, props: { params: Promise<{ assetId: string }> }) {
  const params = await props.params;
  if (!(await checkAssetAccess(params.assetId)).ok) return NextResponse.json({ error: 'Sign in to the event to view this album' }, { status: 403 })
  const body = await req.json()
  if (!body?.body) return NextResponse.json({ error: 'Body required' }, { status: 400 })
  const { data: asset } = await supabaseAdmin.from('assets').select('album_id').eq('id', params.assetId).single()
  if (!asset) return NextResponse.json({ error: 'Asset not found' }, { status: 404 })
  const who = await albumContributor(asset.album_id)
  if (!who) return NextResponse.json({ error: 'Sign in with Google to add a memory' }, { status: 403 })
  const mentions = Array.isArray(body.mentions) ? body.mentions : []
  const { error } = await supabaseAdmin.from('comments').insert({
    asset_id: params.assetId, body: body.body, author_name: (typeof body.author_name === 'string' && body.author_name.trim().slice(0, 80)) || who.name || 'Guest',
    parent_id: body.parent_id || null, markers: body.markers || null, mentions
  } as any)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true }, { status: 201 })
}
