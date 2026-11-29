/**
 * DINK MUSIC — email verification (public GET from the emailed link).
 * Validates: token hash matches + not expired + not already used. On success
 * marks the listener verified, consumes the token, and sets/refreshes the signed
 * listener cookie, then redirects to the site with a success flag.
 *
 * SECURITY (Section 13): tokens are matched by HASH only; the raw token is never
 * stored or logged. No PII is returned in the redirect.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  LISTENER_COOKIE,
  LISTENER_COOKIE_MAX_AGE,
  signListenerCookie,
  hashVerifyToken,
  trustedLinkOrigin,
  DINK_MUSIC_PRODUCTION_ORIGIN,
} from '@/lib/dink-music/listener';
import { rateLimit, clientIp } from '@/lib/dink-music/rate-limit';

export const dynamic = 'force-dynamic';

function redirect(req: NextRequest, status: 'ok' | 'invalid' | 'expired') {
  const origin = trustedLinkOrigin(req.headers.get('host')) || DINK_MUSIC_PRODUCTION_ORIGIN;
  const url = new URL(`${origin}/`);
  url.searchParams.set('dink_music_verify', status);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  try {
    const ip = clientIp(req);
    if (!rateLimit(`${ip}:dm-verify`, 20, 10 * 60 * 1000)) {
      return redirect(req, 'invalid');
    }

    const { searchParams } = new URL(req.url);
    const rawToken = (searchParams.get('token') || '').trim();
    const email = (searchParams.get('e') || '').trim().toLowerCase();
    if (!rawToken || !email) return redirect(req, 'invalid');

    const listener = await prisma.musicListener.findUnique({ where: { email } });
    if (!listener || !listener.verifyTokenHash) return redirect(req, 'invalid');

    // A VALID one-time token is required for EVERY device that gets the verified
    // cookie — including already-verified listeners recovering on a new device.
    // There is NO "already verified → skip the token" shortcut, otherwise anyone
    // could unlock a known email after triggering a recovery. Proving ownership
    // of the emailed token is the only path to the cookie.
    if (listener.verifyTokenUsed) return redirect(req, 'invalid');
    if (listener.verifyTokenExpires && listener.verifyTokenExpires.getTime() < Date.now()) {
      return redirect(req, 'expired');
    }
    if (hashVerifyToken(rawToken) !== listener.verifyTokenHash) {
      return redirect(req, 'invalid');
    }

    await prisma.musicListener.update({
      where: { id: listener.id },
      data: {
        // Idempotent: already-verified recovery keeps it true; first-time sets it.
        emailVerified: true,
        verifyTokenUsed: true,
        // NOTE: verifyTokenHash is deliberately KEPT (not nulled). Reuse is still
        // blocked by the verifyTokenUsed check above, so this changes no external
        // behaviour; the cross-context /claim bridge needs the consumed hash to
        // match the pending-claim it was bound to (flow-specific ownership proof).
        verifyTokenExpires: null,
        lastSeenAt: new Date(),
      },
    });

    const res = redirect(req, 'ok');
    res.cookies.set(
      LISTENER_COOKIE,
      signListenerCookie({ id: listener.id, email: listener.email }),
      { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: LISTENER_COOKIE_MAX_AGE },
    );
    return res;
  } catch (err: any) {
    console.error('[DinkMusic verify GET] error:', err?.message);
    return redirect(req, 'invalid');
  }
}
