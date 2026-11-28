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

export default function OneSignalProvider() {
  // Stage 2 safe-preview guard: only load the OneSignal SDK on the real
  // production host, so Preview/local never registers test devices into the
  // production OneSignal app. Production is unaffected (host matches).
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    setAllowed(isProductionHost());
  }, []);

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
