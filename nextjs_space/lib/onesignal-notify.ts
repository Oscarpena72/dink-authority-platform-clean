/**
 * onesignal-notify.ts
 *
 * Server-side utility for sending push notifications via the OneSignal REST API.
 * Called automatically when an article, tip, or junior article is published.
 *
 * Required env var:
 *   ONESIGNAL_REST_API_KEY  — found in OneSignal dashboard › Settings › Keys & IDs
 *
 * OneSignal REST API docs: https://documentation.onesignal.com/reference/create-notification
 */

const ONESIGNAL_APP_ID = '807b26b8-86b2-4608-b25c-7e143dd7cc29';
const ONESIGNAL_API_URL = 'https://onesignal.com/api/v1/notifications';

export interface PushPayload {
  /** Article title — sent as the notification heading */
  title: string;
  /** Short excerpt or description — sent as the notification body */
  excerpt?: string | null;
  /** Absolute URL the notification opens (e.g. /articles/my-slug) */
  url: string;
  /** Cover image URL for the notification (optional, shown on Android / Chrome) */
  imageUrl?: string | null;
  /**
   * BCP-47 locale of the article content (en | es | pt).
   * The title will be keyed to this locale in OneSignal's headings map
   * so subscribers whose browser language matches receive it natively.
   * Subscribers on other locales still receive the notification — OneSignal
   * falls back to "en" automatically.
   */
  locale?: string;
}

/**
 * Send a push notification to ALL OneSignal web subscribers.
 * Fire-and-forget — errors are logged but never thrown, so a notification
 * failure never blocks the article publish response.
 */
export async function sendPushNotification(payload: PushPayload): Promise<void> {
  // Stage 2 safe-preview guard: never fire real push notifications to the
  // production OneSignal app outside production. Simulate instead.
  const { EXTERNAL_OPS_ENABLED, dryRunLog } = await import('./env-guard');
  if (!EXTERNAL_OPS_ENABLED) {
    dryRunLog('OneSignal', 'sendPushNotification', { title: payload.title, url: payload.url });
    return;
  }

  const apiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!apiKey) {
    console.warn('[OneSignal] ONESIGNAL_REST_API_KEY not set — push notification skipped.');
    return;
  }

  const locale = payload.locale ?? 'en';

  // Build multi-language headings and contents maps
  // If the article is in ES or PT, non-matching subscribers still get the title
  // because OneSignal falls back to the "en" key — so we always include "en".
  const headings: Record<string, string> = { en: payload.title };
  const contents: Record<string, string> = { en: payload.excerpt ?? 'New article published on Dink Authority Magazine.' };
  if (locale !== 'en') {
    headings[locale] = payload.title;
    contents[locale] = payload.excerpt ?? headings.en;
  }

  // Absolute URL: OneSignal requires full https:// URL for the web push link
  const baseUrl = process.env.NEXTAUTH_URL ?? 'https://dinkauthoritymagazine.com';
  const absoluteUrl = payload.url.startsWith('http') ? payload.url : `${baseUrl}${payload.url}`;

  const body: Record<string, unknown> = {
    app_id: ONESIGNAL_APP_ID,
    included_segments: ['All'],   // send to every subscribed device
    headings,
    contents,
    url: absoluteUrl,
    // Chrome / Android: show the article cover image in the notification
    ...(payload.imageUrl ? { big_picture: payload.imageUrl, chrome_web_image: payload.imageUrl } : {}),
    // Small icon (bell) — uses the site's favicon served from /favicon-32x32.png
    chrome_web_icon: `${baseUrl}/favicon-32x32.png`,
  };

  try {
    const res = await fetch(ONESIGNAL_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      console.error('[OneSignal] API error', res.status, JSON.stringify(json));
    } else {
      console.log('[OneSignal] Push sent — notification id:', json?.id, '| recipients:', json?.recipients);
    }
  } catch (err) {
    console.error('[OneSignal] Network error sending push notification:', err);
  }
}
