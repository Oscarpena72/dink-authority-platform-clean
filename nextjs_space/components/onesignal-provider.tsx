"use client";
/**
 * OneSignalProvider
 *
 * Loads the OneSignal Web SDK (v16) and initialises it using the
 * OneSignalDeferred queue pattern.  The notify button is disabled so
 * the site's own cookie/push banner handles opt-in UX.
 *
 * We reuse the site's existing /sw.js so there is only ONE service
 * worker registered at scope /.  OneSignal's SW code is injected via
 * importScripts() at the top of public/sw.js.
 */

import Script from 'next/script';
import { useEffect, useState } from 'react';
import { isProductionHost } from '@/lib/is-production-host';

const ONESIGNAL_APP_ID = '807b26b8-86b2-4608-b25c-7e143dd7cc29';

/**
 * DINK MUSIC segmentation tag. MUST match DINK_MUSIC_OPTIN_TAG in
 * lib/dink-music/push.ts (the server segments its sends by this exact tag).
 * Editorial (magazine) notifications use the default "All" segment and are
 * never touched here, so the two notification channels stay independent.
 */
const DINK_MUSIC_OPTIN_TAG = 'dink_music_optin';

/**
 * Identify/segment THIS device for DINK MUSIC notifications only.
 *  - enable=true : (ask permission if needed and) add the dink_music_optin tag.
 *  - enable=false: remove ONLY that tag. We never unsubscribe the device, so the
 *    editorial push subscription is left intact — cancelling DINK MUSIC alerts
 *    does not affect DINK Authority Magazine alerts (and vice-versa).
 *
 * Safe everywhere: if the OneSignal SDK is not loaded (Preview/local, where the
 * provider renders nothing to keep dry-run), this is a no-op — no real device is
 * ever registered or tagged outside production.
 */
export function setDinkMusicPushTag(enable: boolean): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { OneSignalDeferred?: Array<(os: any) => void> };
  if (!w.OneSignalDeferred) return; // SDK not loaded → dry-run, no-op
  w.OneSignalDeferred.push(async (OneSignal: any) => {
    try {
      if (enable) {
        // Prompt for browser permission only if not already granted. This does
        // not change the editorial subscription state.
        if (OneSignal?.Notifications && OneSignal.Notifications.permission !== true) {
          await OneSignal.Notifications.requestPermission();
        }
        await OneSignal.User?.addTag(DINK_MUSIC_OPTIN_TAG, 'true');
      } else {
        await OneSignal.User?.removeTag(DINK_MUSIC_OPTIN_TAG);
      }
    } catch {
      /* best-effort tagging; never block the UI */
    }
  });
}

export default function OneSignalProvider() {
  // Stage 2 safe-preview guard: only load the OneSignal SDK on the real
  // production host, so Preview/local never registers test devices into the
  // production OneSignal app. Production is unaffected (host matches).
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    setAllowed(isProductionHost());
  }, []);

  // Reconcile this device's DINK MUSIC segmentation tag with the listener's
  // stored consent: if the current (cookie-identified) listener opted into DINK
  // MUSIC notifications, make sure the dink_music_optin tag is present on their
  // OneSignal device. Runs only once the SDK is allowed to load (production).
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    fetch('/api/dink-music/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        if (d.registered && d.pushOptIn) setDinkMusicPushTag(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [allowed]);

  if (!allowed) return null;

  return (
    <>
      {/* Queue init callback before SDK loads */}
      <Script
        id="onesignal-init"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.OneSignalDeferred = window.OneSignalDeferred || [];
            window.OneSignalDeferred.push(async function(OneSignal) {
              await OneSignal.init({
                appId: "${ONESIGNAL_APP_ID}",
                serviceWorkerPath: "/sw.js",
                serviceWorkerParam: { scope: "/" },
                notifyButton: { enable: false },
                autoResubscribe: true,
              });
            });
          `,
        }}
      />
      {/* SDK script — reads OneSignalDeferred on load and processes callbacks */}
      <Script
        id="onesignal-sdk"
        src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
        strategy="afterInteractive"
      />
    </>
  );
}
