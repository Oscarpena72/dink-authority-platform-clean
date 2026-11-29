/**
 * DINK MUSIC — cross-context access bridge (iOS installed app ⟷ Safari).
 *
 * GET ?t=<pendingClaim>: the client that STARTED registration (and holds the
 * signed pending-claim token in its OWN localStorage) asks whether its listener
 * has since been verified. This is needed because on iOS the emailed link opens
 * in Safari, whose verified cookie never reaches the installed app (separate
 * cookie contexts). If the pending-claim signature is valid AND the listener is
 * now emailVerified, we issue the verified listener cookie IN THIS context.
 *
 * SECURITY: the verified cookie is granted ONLY when BOTH hold:
 *  (a) a valid HMAC-signed pending-claim token for this listener — issued only
 *      to the client that called /register or /recover for this email; AND
 *  (b) listener.emailVerified === true — which requires clicking the one-time
 *      link emailed to the address (proving inbox ownership).
 * Knowing or registering an email is NOT enough on its own: email ownership
 * stays the only gate, exactly as in /verify. No PII is ever returned, and the
 * response is uniform ({ ready }) so nothing about account existence leaks.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  LISTENER_COOKIE,
  LISTENER_COOKIE_MAX_AGE,
  signListenerCookie,
  verifyPendingClaim,
} from '@/lib/dink-music/listener';
import { rateLimit, clientIp } from '@/lib/dink-music/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    // Polling endpoint; generous limit so two devices behind ONE shared IP
    // (the exact reported scenario) never block each other.
    const ip = clientIp(req);
    if (!rateLimit(`${ip}:dm-claim`, 240, 10 * 60 * 1000)) {
      return NextResponse.json({ ready: false }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const token = (searchParams.get('t') || '').trim();
    const claim = verifyPendingClaim(token);
    if (!claim) return NextResponse.json({ ready: false });

    const listener = await prisma.musicListener.findUnique({
      where: { id: claim.lid },
      select: { id: true, email: true, emailVerified: true },
    });
    if (!listener || !listener.emailVerified) {
      return NextResponse.json({ ready: false });
    }

    const res = NextResponse.json({ ready: true });
    res.cookies.set(
      LISTENER_COOKIE,
      signListenerCookie({ id: listener.id, email: listener.email }),
      { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: LISTENER_COOKIE_MAX_AGE },
    );
    // Best-effort lastSeen (non-blocking).
    prisma.musicListener
      .update({ where: { id: listener.id }, data: { lastSeenAt: new Date() } })
      .catch(() => {});
    return res;
  } catch (err: any) {
    console.error('[DinkMusic claim GET] error:', err?.message);
    return NextResponse.json({ ready: false });
  }
}
