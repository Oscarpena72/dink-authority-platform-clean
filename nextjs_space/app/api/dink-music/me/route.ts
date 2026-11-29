/**
 * DINK MUSIC — current listener + access recovery (public).
 *
 * GET  : returns the minimal status of the current listener (from the signed
 *        cookie). NEVER returns phone/token/PII — only
 *        { registered, emailVerified, pushOptIn }.
 * POST : recover access from another device by email. Access is ALWAYS re-granted
 *        by EMAIL OWNERSHIP: we email a one-time link and only the /verify route
 *        (reached by clicking that link) issues the verified cookie. This route
 *        NEVER sets a verified cookie on its own — so knowing an email is not
 *        enough to impersonate a listener on a new device. The response is
 *        uniform to avoid leaking which emails exist (Section 13).
 * PATCH: the current (verified) listener toggles their DINK MUSIC push
 *        notification consent (pushOptIn) on/off. Requires a valid listener
 *        cookie. Independent from the editorial (magazine) notifications.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  LISTENER_COOKIE,
  LISTENER_COOKIE_MAX_AGE,
  signListenerCookie,
  verifyListenerCookie,
  generateVerifyToken,
  hashVerifyToken,
  isValidEmail,
  trustedLinkOrigin,
  signPendingClaim,
} from '@/lib/dink-music/listener';
import { sendVerificationEmail } from '@/lib/dink-music/email';
import { rateLimit, clientIp } from '@/lib/dink-music/rate-limit';
import { EXTERNAL_OPS_ENABLED } from '@/lib/env-guard';

export const dynamic = 'force-dynamic';

const VERIFY_TTL_MS = 1000 * 60 * 60 * 24;

function baseUrl(req: NextRequest): string {
  const origin = trustedLinkOrigin(req.headers.get('host'));
  if (!origin) throw new Error('No trusted origin for recovery link');
  return origin;
}

export async function GET(req: NextRequest) {
  try {
    const cookie = req.cookies.get(LISTENER_COOKIE)?.value;
    const payload = verifyListenerCookie(cookie);
    if (!payload) {
      return NextResponse.json({ registered: false, emailVerified: false });
    }
    const listener = await prisma.musicListener.findUnique({
      where: { id: payload.id },
      select: { id: true, emailVerified: true, pushOptIn: true },
    });
    if (!listener) {
      return NextResponse.json({ registered: false, emailVerified: false, pushOptIn: false });
    }
    // Touch lastSeenAt (best-effort, non-blocking).
    prisma.musicListener
      .update({ where: { id: listener.id }, data: { lastSeenAt: new Date() } })
      .catch(() => {});
    return NextResponse.json({
      registered: true,
      emailVerified: listener.emailVerified,
      pushOptIn: listener.pushOptIn,
    });
  } catch (err: any) {
    console.error('[DinkMusic me GET] error:', err?.message);
    return NextResponse.json({ registered: false, emailVerified: false });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    if (!rateLimit(`${ip}:dm-recover`, 5, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: 'Too many attempts. Please try again later.' },
        { status: 429 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const listener = await prisma.musicListener.findUnique({ where: { email } });

    // Uniform response regardless of existence (no account enumeration).
    const uniform = {
      success: true,
      message: 'If that email is registered, we just sent you a link.',
    } as Record<string, unknown>;

    if (!listener) {
      // Uniform shape incl. a pending-claim token bound to a NON-existent id, so
      // the response is indistinguishable from the real case (no enumeration)
      // and /claim will simply never report ready for it.
      return NextResponse.json({
        ...uniform,
        pendingClaim: signPendingClaim(generateVerifyToken(), hashVerifyToken(generateVerifyToken())),
      });
    }

    // SECURITY (Section 13): recovery from a new device must PROVE email
    // ownership. We NEVER restore the verified cookie here just because the
    // caller typed a known email. For BOTH verified and unverified listeners we
    // issue a fresh one-time token and email the link; only /verify (opened from
    // that emailed link) sets the verified cookie. This closes the impersonation
    // gap where any visitor could unlock access by guessing a registered email.
    const rawToken = generateVerifyToken();
    const verifyTokenHash = hashVerifyToken(rawToken);
    await prisma.musicListener.update({
      where: { id: listener.id },
      data: {
        verifyTokenHash,
        verifyTokenExpires: new Date(Date.now() + VERIFY_TTL_MS),
        verifyTokenUsed: false,
      },
    });
    const verifyUrl = `${baseUrl(req)}/api/dink-music/verify?token=${rawToken}&e=${encodeURIComponent(email)}`;
    const sent = await sendVerificationEmail({ to: email, verifyUrl });
    const out: Record<string, unknown> = {
      ...uniform,
      // Cross-context bridge token bound to THIS recovery flow's verify-token
      // hash: lets the device that asked for recovery pick up the verified cookie
      // after the emailed link is opened elsewhere — but ONLY once this exact
      // challenge is consumed, so a known email alone never unlocks access.
      pendingClaim: signPendingClaim(listener.id, verifyTokenHash),
    };
    if (!EXTERNAL_OPS_ENABLED && sent.previewVerifyUrl) {
      out.previewVerifyUrl = sent.previewVerifyUrl;
    }
    return NextResponse.json(out);
  } catch (err: any) {
    console.error('[DinkMusic me POST] error:', err?.message);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}

/**
 * PATCH — the current verified listener toggles their DINK MUSIC push consent.
 * Body: { pushOptIn: boolean }. Requires a valid listener cookie. This updates
 * ONLY the DINK MUSIC consent flag; it never touches the editorial (magazine)
 * notification subscription, so cancelling one does not affect the other.
 */
export async function PATCH(req: NextRequest) {
  try {
    const cookie = req.cookies.get(LISTENER_COOKIE)?.value;
    const payload = verifyListenerCookie(cookie);
    if (!payload) {
      return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    if (typeof body.pushOptIn !== 'boolean') {
      return NextResponse.json({ error: 'pushOptIn (boolean) is required.' }, { status: 400 });
    }
    const pushOptIn: boolean = body.pushOptIn;

    const listener = await prisma.musicListener.findUnique({
      where: { id: payload.id },
      select: { id: true, emailVerified: true },
    });
    if (!listener) {
      return NextResponse.json({ error: 'Not authorized.' }, { status: 401 });
    }

    const updated = await prisma.musicListener.update({
      where: { id: listener.id },
      data: {
        pushOptIn,
        pushOptInAt: pushOptIn ? new Date() : null,
        lastSeenAt: new Date(),
      },
      select: { pushOptIn: true },
    });

    return NextResponse.json({ success: true, pushOptIn: updated.pushOptIn });
  } catch (err: any) {
    console.error('[DinkMusic me PATCH] error:', err?.message);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
