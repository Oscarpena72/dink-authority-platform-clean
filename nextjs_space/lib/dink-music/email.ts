/**
 * DINK MUSIC — verification email (server-side only).
 *
 * WHY THIS FILE IS INDISPENSABLE (Section 11 justification):
 * The listener email-verification flow needs its OWN transactional email with a
 * DINK MUSIC verification link. The existing `lib/brevo.ts` only exposes
 * `sendWelcomeEmail` (a different template, for magazine subscribers) and keeps
 * `brevoFetch` module-private. Rather than MODIFY the approved editorial file
 * `lib/brevo.ts`, we add this small, DINK MUSIC-scoped helper that reuses the
 * SAME Brevo account/infra (same API key, same /smtp/email endpoint) and the
 * SAME dry-run guard. No editorial file is touched.
 *
 * SAFETY: In every non-production environment EXTERNAL_OPS_ENABLED is false, so
 * no real email is ever sent during preview/testing. In that case we return the
 * verification link so the flow can be exercised manually in the preview only.
 * In production this preview link is NEVER returned (Section 13).
 */
import { EXTERNAL_OPS_ENABLED, dryRunLog } from '../env-guard';

const BREVO_API_KEY = process.env.BREVO_API_KEY || '';
const DEFAULT_FROM_EMAIL =
  process.env.DEFAULT_FROM_EMAIL || 'contact@dinkauthoritymagazine.com';
const DEFAULT_FROM_NAME = 'DINK MUSIC';
const BREVO_BASE = 'https://api.brevo.com/v3';

export interface SendVerificationArgs {
  to: string;
  verifyUrl: string;
}

export interface SendVerificationResult {
  ok: boolean;
  dryRun: boolean;
  /** Only populated in non-production (preview) so the flow can be tested. */
  previewVerifyUrl?: string;
}

function buildHtml(verifyUrl: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#090426;color:#ffffff;padding:32px;border-radius:12px;max-width:520px;margin:auto">
    <h1 style="color:#39FF14;font-size:22px;margin:0 0 8px">DINK MUSIC</h1>
    <p style="color:#c9c9d6;font-size:13px;margin:0 0 24px">THE SOUND OF PICKLEBALL</p>
    <h2 style="font-size:18px;margin:0 0 12px">Confirm your email to start listening</h2>
    <p style="font-size:14px;line-height:1.6;color:#e5e5ee">
      Welcome! Confirm your email address to unlock <strong>FREE MUSIC. 24/7.</strong>
      Register once. Listen anytime.
    </p>
    <p style="text-align:center;margin:28px 0">
      <a href="${verifyUrl}"
         style="background:#39FF14;color:#090426;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px;display:inline-block;font-size:15px">
        Confirm my email
      </a>
    </p>
    <p style="font-size:12px;color:#9a9aab;line-height:1.6">
      If the button does not work, copy and paste this link into your browser:<br/>
      <span style="color:#39FF14;word-break:break-all">${verifyUrl}</span>
    </p>
    <p style="font-size:12px;color:#6b6b7b;margin-top:24px">
      Your game. Your music. Your lifestyle.
    </p>
  </div>`;
}

/**
 * Send the DINK MUSIC verification email. Dry-run safe: never sends a real
 * email outside production; returns the link for manual preview testing instead.
 */
export async function sendVerificationEmail(
  args: SendVerificationArgs,
): Promise<SendVerificationResult> {
  const { to, verifyUrl } = args;

  if (!EXTERNAL_OPS_ENABLED) {
    dryRunLog('Brevo', 'POST /smtp/email (dink-music verify)', { to });
    // Preview-only: expose the link so the listener flow can be exercised.
    return { ok: true, dryRun: true, previewVerifyUrl: verifyUrl };
  }

  if (!BREVO_API_KEY) {
    console.warn('[DinkMusic email] BREVO_API_KEY not configured — skipping send');
    return { ok: false, dryRun: false };
  }

  try {
    const res = await fetch(`${BREVO_BASE}/smtp/email`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: { email: DEFAULT_FROM_EMAIL, name: DEFAULT_FROM_NAME },
        to: [{ email: to }],
        subject: 'Confirm your email — DINK MUSIC',
        htmlContent: buildHtml(verifyUrl),
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error(`[DinkMusic email] send failed (${res.status}):`, text);
      return { ok: false, dryRun: false };
    }
    return { ok: true, dryRun: false };
  } catch (err: any) {
    console.error('[DinkMusic email] send error:', err?.message);
    return { ok: false, dryRun: false };
  }
}
