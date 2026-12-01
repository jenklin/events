import { NextResponse } from 'next/server'
export async function GET(_: Request, props: { params: Promise<{ uid: string }> }) {
  const params = await props.params;
  return NextResponse.redirect(`https://videodelivery.net/${params.uid}/manifest/video.m3u8`)
}
