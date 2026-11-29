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
 * SECURITY: the verified cookie is granted ONLY when ALL hold:
 *  (a) a valid HMAC-signed pending-claim token — issued only to the client that
 *      called /register or /recover for this email, and bound to BOTH the
 *      listener id AND the verify-token hash (vth) of THAT same flow; AND
 *  (b) listener.emailVerified === true; AND
 *  (c) listener.verifyTokenUsed === true AND listener.verifyTokenHash === vth —
 *      i.e. the EXACT one-time challenge bound to this claim was consumed by
 *      clicking the link emailed to the address (proving inbox ownership in THIS
 *      flow). This is what keeps recovery from a new device safe: a known email
 *      alone unlocks nothing, and a stale claim can never ride on a later,
 *      unrelated verification — the vth must match the consumed challenge.
 * No PII is ever returned, and the response is uniform ({ ready }) so nothing
 * about account existence leaks.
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
      select: {
        id: true,
        email: true,
        emailVerified: true,
        verifyTokenUsed: true,
        verifyTokenHash: true,
      },
    });
    // Ready ONLY when the EXACT challenge bound to this claim (vth) has been
    // consumed by clicking the emailed link in this same flow. Checking
    // emailVerified alone would be insufficient: that flag is persistent, so a
    // new device recovering a known email would otherwise unlock without proving
    // ownership. Requiring verifyTokenUsed===true AND verifyTokenHash===vth ties
    // the grant to a fresh, flow-specific email-ownership proof.
    if (
      !listener ||
      !listener.emailVerified ||
      !listener.verifyTokenUsed ||
      !listener.verifyTokenHash ||
      listener.verifyTokenHash !== claim.vth
    ) {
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
