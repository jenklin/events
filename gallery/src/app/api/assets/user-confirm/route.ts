import { NextResponse } from 'next/server'
import { albumContributor, verifyUploadTicket } from '@/lib/eventGate'
import { supabaseAdmin } from '@/lib/supabase'

// Records a guest's uploaded photo, credited to the person whose ticket it was.
export async function POST(req: Request) {
  try {
    const { album_id, provider_id, original_filename, ticket } = (await req.json()) || {}
    if (typeof album_id !== 'string' || typeof provider_id !== 'string' || !album_id || !provider_id) {
      return NextResponse.json({ error: 'album_id and provider_id required' }, { status: 400 })
    }
    const who = await albumContributor(album_id)
    if (!who || !verifyUploadTicket(ticket, album_id, provider_id, who.email)) {
      return NextResponse.json({ error: 'Sign in with Google to add photos' }, { status: 403 })
    }
    const now = new Date().toISOString()
    const { data, error } = await supabaseAdmin.from('assets').insert({
      album_id,
      provider_id,
      type: 'image',
      original_filename: typeof original_filename === 'string' ? original_filename.slice(0, 255) : null,
      captured_at: now,
      metadata: {
        uploaded_by_email: who.email,
        uploaded_by_name: who.name || who.email.split('@')[0],
        upload_source: 'user_upload',
        uploaded_at: now,
      },
    } as any).select('id').single()
    if (error) {
      console.error('Asset creation error:', error.message)
      return NextResponse.json({ error: 'Failed to save the photo' }, { status: 500 })
    }
    return NextResponse.json({ asset_id: data.id }, { status: 201 })
  } catch (error) {
    console.error('User upload confirm error:', error)
    return NextResponse.json({ error: 'Failed to confirm upload' }, { status: 500 })
  }
}
