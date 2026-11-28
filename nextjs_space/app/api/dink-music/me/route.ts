/**
 * DINK MUSIC — current listener + access recovery (public).
 *
 * GET : returns the minimal status of the current listener (from the signed
 *       cookie). NEVER returns phone/token/PII — only { registered, emailVerified }.
 * POST: recover access from another device by email. If the email belongs to a
 *       verified listener we re-issue the signed cookie. If unverified, we resend
 *       the verification email (dry-run safe). The response is intentionally
 *       uniform to avoid leaking which emails exist (Section 13).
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
} from '@/lib/dink-music/listener';
import { sendVerificationEmail } from '@/lib/dink-music/email';
import { rateLimit, clientIp } from '@/lib/dink-music/rate-limit';
import { EXTERNAL_OPS_ENABLED } from '@/lib/env-guard';

export const dynamic = 'force-dynamic';

const VERIFY_TTL_MS = 1000 * 60 * 60 * 24;

function baseUrl(req: NextRequest): string {
  const envBase = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL;
  if (envBase) return envBase.replace(/\/$/, '');
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  const host = req.headers.get('host') || 'dinkauthoritymagazine.com';
  return `${proto}://${host}`;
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
      select: { id: true, emailVerified: true },
    });
    if (!listener) {
      return NextResponse.json({ registered: false, emailVerified: false });
    }
    // Touch lastSeenAt (best-effort, non-blocking).
    prisma.musicListener
      .update({ where: { id: listener.id }, data: { lastSeenAt: new Date() } })
      .catch(() => {});
    return NextResponse.json({ registered: true, emailVerified: listener.emailVerified });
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
      return NextResponse.json(uniform);
    }

    if (listener.emailVerified) {
      // Known + verified → restore access on this device via the cookie.
      const res = NextResponse.json({ ...uniform, restored: true });
      res.cookies.set(
        LISTENER_COOKIE,
        signListenerCookie({ id: listener.id, email: listener.email }),
        { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: LISTENER_COOKIE_MAX_AGE },
      );
      return res;
    }

    // Unverified → re-issue token + resend verification email (dry-run safe).
    const rawToken = generateVerifyToken();
    await prisma.musicListener.update({
      where: { id: listener.id },
      data: {
        verifyTokenHash: hashVerifyToken(rawToken),
        verifyTokenExpires: new Date(Date.now() + VERIFY_TTL_MS),
        verifyTokenUsed: false,
      },
    });
    const verifyUrl = `${baseUrl(req)}/api/dink-music/verify?token=${rawToken}&e=${encodeURIComponent(email)}`;
    const sent = await sendVerificationEmail({ to: email, verifyUrl });
    const out: Record<string, unknown> = { ...uniform };
    if (!EXTERNAL_OPS_ENABLED && sent.previewVerifyUrl) {
      out.previewVerifyUrl = sent.previewVerifyUrl;
    }
    return NextResponse.json(out);
  } catch (err: any) {
    console.error('[DinkMusic me POST] error:', err?.message);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
