/**
 * DINK MUSIC — listener registration (public).
 * POST: validate email + country + phone, create/attach a MusicListener, issue a
 * verification token (only the HASH is stored), send the verification email
 * (dry-run safe), and set the signed listener cookie.
 *
 * SECURITY (Section 13): server-side validation, rate limiting, duplicate guard,
 * and NO PII/token ever returned. The raw token leaves the server ONLY inside
 * the emailed link (and, in preview only, the dry-run testing link).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  LISTENER_COOKIE,
  LISTENER_COOKIE_MAX_AGE,
  signListenerCookie,
  generateVerifyToken,
  hashVerifyToken,
  isValidEmail,
  toE164,
} from '@/lib/dink-music/listener';
import { sendVerificationEmail } from '@/lib/dink-music/email';
import { rateLimit, clientIp } from '@/lib/dink-music/rate-limit';
import { EXTERNAL_OPS_ENABLED } from '@/lib/env-guard';

export const dynamic = 'force-dynamic';

const VERIFY_TTL_MS = 1000 * 60 * 60 * 24; // 24h

function baseUrl(req: NextRequest): string {
  const envBase = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL;
  if (envBase) return envBase.replace(/\/$/, '');
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  const host = req.headers.get('host') || 'dinkauthoritymagazine.com';
  return `${proto}://${host}`;
}

export async function POST(req: NextRequest) {
  try {
    // Rate limit: 5 registration attempts / 10 min / IP.
    const ip = clientIp(req);
    if (!rateLimit(`${ip}:dm-register`, 5, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: 'Too many attempts. Please try again later.' },
        { status: 429 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? '').trim().toLowerCase();
    const countryCode = String(body.countryCode ?? '').trim().toUpperCase();
    const dialCodeRaw = String(body.dialCode ?? '').trim();
    const phoneRaw = String(body.phone ?? '').trim();
    const pushOptIn = body.pushOptIn === true;

    // ── Server-side validation ──
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!/^[A-Z]{2}$/.test(countryCode)) {
      return NextResponse.json({ error: 'Please select a valid country.' }, { status: 400 });
    }
    // The selected country must be an active DINK MUSIC country.
    const country = await prisma.musicCountry.findUnique({ where: { isoCode: countryCode } });
    if (!country || !country.isActive) {
      return NextResponse.json({ error: 'Selected country is not available.' }, { status: 400 });
    }
    const dialCode = dialCodeRaw || country.dialCode;
    const phoneE164 = toE164(dialCode, phoneRaw);
    if (!phoneE164) {
      return NextResponse.json({ error: 'Please enter a valid phone number.' }, { status: 400 });
    }

    // ── Prepare verification token (store only the hash) ──
    const rawToken = generateVerifyToken();
    const verifyTokenHash = hashVerifyToken(rawToken);
    const verifyTokenExpires = new Date(Date.now() + VERIFY_TTL_MS);

    // ── Duplicate guard: upsert by unique email (no duplicate listeners) ──
    const existing = await prisma.musicListener.findUnique({ where: { email } });

    const listener = existing
      ? await prisma.musicListener.update({
          where: { email },
          data: {
            countryCode,
            dialCode,
            phoneE164,
            // Only (re)issue a token if still unverified.
            ...(existing.emailVerified
              ? {}
              : { verifyTokenHash, verifyTokenExpires, verifyTokenUsed: false }),
            pushOptIn,
            pushOptInAt: pushOptIn ? new Date() : null,
            lastSeenAt: new Date(),
          },
        })
      : await prisma.musicListener.create({
          data: {
            email,
            countryCode,
            dialCode,
            phoneE164,
            verifyTokenHash,
            verifyTokenExpires,
            verifyTokenUsed: false,
            pushOptIn,
            pushOptInAt: pushOptIn ? new Date() : null,
          },
        });

    // ── Send verification email (dry-run safe) unless already verified ──
    let previewVerifyUrl: string | undefined;
    if (!listener.emailVerified) {
      const verifyUrl = `${baseUrl(req)}/api/dink-music/verify?token=${rawToken}&e=${encodeURIComponent(email)}`;
      const sent = await sendVerificationEmail({ to: email, verifyUrl });
      // Expose the testing link ONLY in preview (never in production).
      if (!EXTERNAL_OPS_ENABLED) previewVerifyUrl = sent.previewVerifyUrl;
    }

    // ── Set the signed, httpOnly listener cookie (separate from NextAuth) ──
    const res = NextResponse.json({
      success: true,
      emailVerified: listener.emailVerified,
      message: listener.emailVerified
        ? 'Welcome back! You are verified.'
        : 'Check your email to confirm your address.',
      // Preview-only testing aid; omitted entirely in production.
      ...(previewVerifyUrl ? { previewVerifyUrl } : {}),
    });
    res.cookies.set(LISTENER_COOKIE, signListenerCookie({ id: listener.id, email: listener.email }), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: LISTENER_COOKIE_MAX_AGE,
    });
    return res;
  } catch (err: any) {
    console.error('[DinkMusic register POST] error:', err?.message);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
