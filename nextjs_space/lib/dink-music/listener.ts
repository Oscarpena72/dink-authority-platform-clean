/**
 * DINK MUSIC — listener identity & helpers (server-side only).
 *
 * The listener is identified by a SIGNED, httpOnly cookie that is completely
 * separate from the magazine's NextAuth session cookie. We never touch
 * next-auth.session-token, authOptions, User/Account/Session. A registered
 * listener stays anonymous to the magazine; an admin's session is unaffected.
 *
 * Secrets: reuse NEXTAUTH_SECRET as the HMAC key (no new secret is introduced).
 */
import crypto from 'crypto';

export const LISTENER_COOKIE = 'dink_music_listener';
export const LISTENER_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

function hmacKey(): string {
  // Reuse the existing app secret; fall back to a constant only in local dev.
  return process.env.NEXTAUTH_SECRET || 'dink-music-dev-secret';
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function b64urlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export interface ListenerCookiePayload {
  id: string;
  email: string;
}

/** Produce a tamper-proof cookie value: base64url(payload).hmac */
export function signListenerCookie(payload: ListenerCookiePayload): string {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', hmacKey()).update(body).digest();
  return `${body}.${b64url(sig)}`;
}

/** Verify + parse a cookie value. Returns null if missing/tampered. */
export function verifyListenerCookie(value: string | undefined | null): ListenerCookiePayload | null {
  if (!value || !value.includes('.')) return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', hmacKey()).update(body).digest();
  let provided: Buffer;
  try {
    provided = b64urlDecode(sig);
  } catch {
    return null;
  }
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return null;
  }
  try {
    const parsed = JSON.parse(b64urlDecode(body).toString('utf8'));
    if (parsed && typeof parsed.id === 'string' && typeof parsed.email === 'string') {
      return parsed as ListenerCookiePayload;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/* ───── Cross-context access bridge (iOS installed app ⟷ Safari) ─────
 *
 * On iOS the installed app (PWA standalone) and Safari are SEPARATE cookie
 * contexts. The emailed verification link always opens in Safari, so the
 * verified listener cookie set by /verify never reaches the installed app, and
 * the app keeps asking to register.
 *
 * The bridge: the client that STARTED registration keeps a short-lived,
 * HMAC-signed "pending-claim" token (in its OWN localStorage). After the email
 * is verified (in any context), that client presents the token to /claim, which
 * issues the verified cookie IN the client's context — but ONLY if the listener
 * is already emailVerified. So email ownership remains the one and only gate:
 * holding a pending-claim token alone unlocks nothing.
 */

/** Pending-claim tokens are valid for the same window as the verify token. */
export const PENDING_CLAIM_TTL_MS = 1000 * 60 * 60 * 24; // 24h

interface PendingClaimPayload {
  lid: string; // listener id
  vth: string; // verify-token HASH issued in THIS same flow — binds the claim to
  //              one specific email challenge, so the claim can only become ready
  //              when THAT challenge is consumed by clicking the emailed link.
  p: 'pc'; // purpose marker — kept distinct from the identity cookie payload
  iat: number; // issued-at (ms) for TTL
}

/**
 * Sign a pending-claim token bound to BOTH a listener id and the verify-token
 * hash issued in the same /register or /recover flow (HMAC, reuses the app
 * secret). The vth binding is what makes recovery from a new device still
 * require email ownership: /claim becomes ready only when the listener has
 * consumed THIS exact challenge (verifyTokenUsed===true AND stored
 * verifyTokenHash===vth), which only happens when the one-time emailed link is
 * clicked. A stale claim can never ride on a later, unrelated verification.
 */
export function signPendingClaim(listenerId: string, verifyTokenHash: string): string {
  const body = b64url(
    JSON.stringify({
      lid: listenerId,
      vth: verifyTokenHash,
      p: 'pc',
      iat: Date.now(),
    } as PendingClaimPayload),
  );
  const sig = crypto.createHmac('sha256', hmacKey()).update(body).digest();
  return `${body}.${b64url(sig)}`;
}

/** Verify a pending-claim token. Returns { lid, vth } if valid & unexpired, else null. */
export function verifyPendingClaim(
  value: string | undefined | null,
): { lid: string; vth: string } | null {
  if (!value || !value.includes('.')) return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', hmacKey()).update(body).digest();
  let provided: Buffer;
  try {
    provided = b64urlDecode(sig);
  } catch {
    return null;
  }
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return null;
  }
  try {
    const parsed = JSON.parse(b64urlDecode(body).toString('utf8'));
    if (
      parsed &&
      parsed.p === 'pc' &&
      typeof parsed.lid === 'string' &&
      typeof parsed.vth === 'string' &&
      typeof parsed.iat === 'number'
    ) {
      if (Date.now() - parsed.iat > PENDING_CLAIM_TTL_MS) return null;
      return { lid: parsed.lid, vth: parsed.vth };
    }
  } catch {
    /* ignore */
  }
  return null;
}

/* ───── Email verification tokens (DINK MUSIC own mechanism) ───── */

/** A long random one-time token (raw value is sent to the user, never stored). */
export function generateVerifyToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Only the hash of the token is persisted. */
export function hashVerifyToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/* ───── Trusted origin for verification / recovery links ───── */

/** The only origin ever used for DINK MUSIC links in production. */
export const DINK_MUSIC_PRODUCTION_ORIGIN = 'https://www.dinkauthoritymagazine.com';

const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/;
const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

function normalizeHost(value: string | null | undefined): string | null {
  const h = (value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');
  return h && HOST_RE.test(h) ? h : null;
}

/**
 * Origin used to build DINK MUSIC verification/recovery links and the
 * post-verification redirect. Never derived from NEXTAUTH_URL /
 * NEXT_PUBLIC_SITE_URL (those may point to another deployment).
 * - production: always DINK_MUSIC_PRODUCTION_ORIGIN.
 * - preview: only this deployment's own Vercel hosts (VERCEL_URL /
 *   VERCEL_BRANCH_URL, set by Vercel). The request Host is used only if it
 *   matches one of them; otherwise the deployment URL is used.
 * - local dev: request Host only if it is localhost/127.0.0.1.
 * Returns null when no trusted origin can be determined (caller must not send a link).
 */
export function trustedLinkOrigin(requestHost: string | null | undefined): string | null {
  const env = process.env.VERCEL_ENV;
  if (env === 'production') return DINK_MUSIC_PRODUCTION_ORIGIN;

  const host = normalizeHost(requestHost);
  if (env === 'preview') {
    const trusted = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
      .map(normalizeHost)
      .filter((h): h is string => !!h && h.endsWith('.vercel.app'));
    if (host && trusted.includes(host)) return `https://${host}`;
    return trusted.length ? `https://${trusted[0]}` : null;
  }

  if (host && LOCAL_HOST_RE.test(host)) return `http://${host}`;
  return null;
}

/* ───── Validation helpers ───── */

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Build an E.164 phone number from a dial code and a national number.
 * Returns null if the result is not a valid E.164 string.
 * E.164: a leading '+', a non-zero first digit, total 8–15 digits.
 */
export function toE164(dialCode: string, nationalNumber: string): string | null {
  const dial = (dialCode || '').replace(/[^\d]/g, '');
  const national = (nationalNumber || '').replace(/[^\d]/g, '');
  if (!dial || !national) return null;
  const e164 = `+${dial}${national}`;
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) return null;
  return e164;
}

/** Coarse device class from a user-agent string (best-effort, never throws). */
export function deviceFromUserAgent(ua: string | null | undefined): string {
  const s = (ua || '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(s)) return 'tablet';
  if (/mobi|iphone|android.*mobile|phone/.test(s)) return 'mobile';
  return 'desktop';
}
