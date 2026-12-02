/**
 * POST /api/events/[eventId]/access
 * Verify a guest against a private event's email allowlist and set the
 * access cookie. Two paths:
 *   { email }                — invited-email check (admin pre-populates
 *                              config.access.allowedEmails)
 *   { supabaseAccessToken }  — Google sign-in via Supabase Auth; the signed-in
 *                              account's email must be on the allowlist
 * The password, and a sign-in that proves the mailbox, also set the photo cookie.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import {
  ACCESS_COOKIE_OPTIONS,
  accessCookieName,
  hashEventPassword,
  isEmailAllowed,
  PASSWORD_GUEST,
  photoCookieName,
  signAccessToken,
  signInProvesEmail,
  signPhotoToken,
} from '@/lib/eventAccess';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, props: { params: Promise<{ eventId: string }> }) {
  const params = await props.params;
  try {
    const supabase = getSupabaseAdmin();
    const { eventId } = params;
    const body = await req.json();

    const { data: event } = await supabase
      .from('events')
      .select('event_id, host_email, config, password_hash')
      .eq('event_id', eventId)
      .single();

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    // Shared event password path — grants access without identifying an email.
    if (typeof body.password === 'string' && body.password) {
      if (event.password_hash && hashEventPassword(body.password) === event.password_hash) {
        const response = NextResponse.json({ ok: true });
        response.cookies.set(
          accessCookieName(event.event_id),
          signAccessToken(PASSWORD_GUEST, event.event_id),
          ACCESS_COOKIE_OPTIONS
        );
        response.cookies.set(photoCookieName(event.event_id), signPhotoToken(PASSWORD_GUEST, event.event_id), ACCESS_COOKIE_OPTIONS);
        return response;
      }
      return NextResponse.json({ error: 'Incorrect event password.' }, { status: 403 });
    }

    let email: string | null = null;
    let proven = false;

    if (typeof body.supabaseAccessToken === 'string' && body.supabaseAccessToken) {
      const { data: userData, error: userError } = await supabase.auth.getUser(
        body.supabaseAccessToken
      );
      if (userError || !userData?.user?.email) {
        return NextResponse.json({ error: 'Sign-in could not be verified' }, { status: 401 });
      }
      email = userData.user.email;
      proven = signInProvesEmail(body.supabaseAccessToken);
    } else if (typeof body.email === 'string') {
      email = body.email;
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    if (!isEmailAllowed(email, event)) {
      return NextResponse.json(
        {
          error:
            "This email isn't on the guest list. Try the email your invitation was sent to, or contact the host.",
        },
        { status: 403 }
      );
    }

    if (body.photos === true && !proven) {
      return NextResponse.json({ error: 'Photos need a Google sign-in or the event password.' }, { status: 403 });
    }

    const response = NextResponse.json({ ok: true, email: email.trim().toLowerCase() });
    // Stay signed in through the event.
    response.cookies.set(accessCookieName(event.event_id), signAccessToken(email, event.event_id), ACCESS_COOKIE_OPTIONS);
    if (proven) {
      response.cookies.set(photoCookieName(event.event_id), signPhotoToken(email, event.event_id), ACCESS_COOKIE_OPTIONS);
    }
    return response;
  } catch (error: any) {
    console.error('Error verifying event access:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
