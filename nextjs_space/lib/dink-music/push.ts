/**
 * DINK MUSIC — segmented push notifications (server-side only).
 *
 * WHY THIS FILE IS INDISPENSABLE (Section 11 justification):
 * The editorial `lib/onesignal-notify.ts` always targets `included_segments:
 * ['All']` (every magazine subscriber) and is wired to the article-publish
 * trigger, which must NOT change. DINK MUSIC needs its OWN segmented send
 * (only listeners who opted into DINK MUSIC notifications). Rather than modify
 * the editorial file, this helper issues a separate OneSignal call that REUSES
 * the SAME OneSignal account/app (same App ID, same REST key) and segments via a
 * tag filter. It shares the SAME dry-run guard, so no real push is ever sent in
 * preview.
 *
 * SEGMENTATION: listeners who opt in are expected to carry the tag
 * `dink_music_optin = "true"` on their OneSignal device (set client-side by the
 * existing OneSignal provider / tagging). We target that tag via `filters`.
 */
import { EXTERNAL_OPS_ENABLED, dryRunLog } from '../env-guard';

const ONESIGNAL_APP_ID = '807b26b8-86b2-4608-b25c-7e143dd7cc29';
const ONESIGNAL_API_URL = 'https://onesignal.com/api/v1/notifications';

/** Tag that marks a device as opted into DINK MUSIC notifications. */
export const DINK_MUSIC_OPTIN_TAG = 'dink_music_optin';

export interface MusicPushPayload {
  title: string;
  message: string;
  url?: string;
}

export interface MusicPushResult {
  ok: boolean;
  dryRun: boolean;
  recipients?: number;
  id?: string;
  error?: string;
}

/**
 * Send a push ONLY to DINK MUSIC opted-in devices (tag filter). Dry-run safe:
 * never fires a real notification outside production.
 */
export async function sendMusicPush(payload: MusicPushPayload): Promise<MusicPushResult> {
  const { title, message, url } = payload;

  if (!EXTERNAL_OPS_ENABLED) {
    dryRunLog('OneSignal', 'sendMusicPush (segmented)', { title, tag: DINK_MUSIC_OPTIN_TAG });
    return { ok: true, dryRun: true, recipients: 0 };
  }

  const apiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!apiKey) {
    return { ok: false, dryRun: false, error: 'ONESIGNAL_REST_API_KEY not set' };
  }

  const baseUrl = process.env.NEXTAUTH_URL ?? 'https://dinkauthoritymagazine.com';
  const absoluteUrl = url ? (url.startsWith('http') ? url : `${baseUrl}${url}`) : baseUrl;

  const body: Record<string, unknown> = {
    app_id: ONESIGNAL_APP_ID,
    // Segment by tag → only DINK MUSIC opted-in devices receive it.
    filters: [{ field: 'tag', key: DINK_MUSIC_OPTIN_TAG, relation: '=', value: 'true' }],
    headings: { en: title },
    contents: { en: message },
    url: absoluteUrl,
    chrome_web_icon: `${baseUrl}/favicon-32x32.png`,
  };

  try {
    const res = await fetch(ONESIGNAL_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${apiKey}` },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({} as any));
    if (!res.ok) {
      return { ok: false, dryRun: false, error: JSON.stringify(json) };
    }
    return { ok: true, dryRun: false, recipients: json?.recipients, id: json?.id };
  } catch (err: any) {
    return { ok: false, dryRun: false, error: err?.message };
  }
}
