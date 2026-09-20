"use client";
/**
 * CookieBanner — unified cookie + push notification consent
 *
 * Modes:
 *  'full'      — first visit: shows cookie preferences panel + push toggle
 *  'push_only' — returning visitor: shows compact push-notification prompt
 *  'hidden'    — nothing to show (user fully consented or session-dismissed)
 *
 * Push every-visit-until-subscribed logic:
 *  - Subscribed:       localStorage push_notification_subscribed = 'true'   → never show again
 *  - Browser blocked:  localStorage push_notification_subscribed = 'browser_blocked' → never show again
 *  - Session dismiss:  sessionStorage push_dismissed_session = '1'           → hide this session, show next visit
 */
import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { Cookie, ChevronDown, ChevronUp, Shield, BarChart3, Megaphone, Bell } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/language-context';

type BannerMode = 'hidden' | 'full' | 'push_only';

interface CookiePreferences {
  essential: boolean;
  analytics: boolean;
  marketing: boolean;
}

function generateSessionId(): string {
  return 'cs_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

export default function CookieBanner() {
  const { t } = useLanguage();
  const [mode, setMode] = useState<BannerMode>('hidden');
  const [showDetails, setShowDetails] = useState(false);
  const [preferences, setPreferences] = useState<CookiePreferences>({
    essential: true,
    analytics: false,
    marketing: false,
  });
  // Push toggle inside cookie panel (full mode) — defaults ON so most users subscribe
  const [pushEnabled, setPushEnabled] = useState(true);
  // Loading indicator while native push dialog is open
  const [pushLoading, setPushLoading] = useState(false);

  // Determine which mode to display on mount
  useEffect(() => {
    try {
      const cookiesSet = !!localStorage.getItem('cookie_preferences');
      const pushStatus = localStorage.getItem('push_notification_subscribed'); // 'true' | 'browser_blocked' | null
      const pushSessionDismissed = sessionStorage.getItem('push_dismissed_session');

      if (!cookiesSet) {
        // First visit — show full banner (cookies + push)
        setMode('full');
      } else if (
        pushStatus !== 'true' &&
        pushStatus !== 'browser_blocked' &&
        !pushSessionDismissed
      ) {
        // Return visit, push still not resolved — show compact push banner
        setMode('push_only');
      }
      // Otherwise: cookies set + push either subscribed/blocked/session-dismissed → stay hidden
    } catch {
      // localStorage unavailable (strict private browsing) — silently skip
    }
  }, []);

  /**
   * Request push permission via OneSignal.
   * Must be called from within a user gesture (button click) so the browser
   * allows the native Notification.requestPermission() call.
   * If OneSignal SDK is not yet loaded, we session-dismiss — the push_only
   * banner will appear on the next visit when the SDK is definitely ready.
   */
  const subscribeToPush = useCallback(async () => {
    setPushLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const os = (window as any).OneSignal;
      if (os?.Notifications) {
        await os.Notifications.requestPermission();
        const perm = typeof Notification !== 'undefined' ? Notification.permission : 'default';
        if (perm === 'granted') {
          localStorage.setItem('push_notification_subscribed', 'true');
        } else if (perm === 'denied') {
          // Browser hard-blocked — stop showing push prompt permanently
          localStorage.setItem('push_notification_subscribed', 'browser_blocked');
        }
        // 'default' (dismissed) → no storage write, shows again next visit
      } else {
        // SDK not ready yet — session dismiss so next visit shows push_only
        sessionStorage.setItem('push_dismissed_session', '1');
      }
    } catch {
      // Unexpected error — session dismiss
      sessionStorage.setItem('push_dismissed_session', '1');
    } finally {
      setPushLoading(false);
    }
  }, []);

  /**
   * Persist cookie preferences to localStorage and record to DB (fire-and-forget).
   */
  const saveConsent = useCallback((prefs: CookiePreferences) => {
    localStorage.setItem('cookie_preferences', JSON.stringify(prefs));
    localStorage.setItem('cookies_accepted', 'true'); // backward compat

    let sessionId = localStorage.getItem('cookie_session_id');
    if (!sessionId) {
      sessionId = generateSessionId();
      localStorage.setItem('cookie_session_id', sessionId);
    }

    // Fire-and-forget — don't block UX
    fetch('/api/cookie-consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        analytics: prefs.analytics,
        marketing: prefs.marketing,
      }),
    }).catch(() => {});
  }, []);

  // ── Full banner handlers ──────────────────────────────────────────────────

  const handleAcceptAll = () => {
    const all = { essential: true, analytics: true, marketing: true };
    setPreferences(all);
    saveConsent(all);
    setMode('hidden');
    if (pushEnabled) {
      // Non-blocking — triggers native dialog immediately from this user gesture
      subscribeToPush();
    } else {
      sessionStorage.setItem('push_dismissed_session', '1');
    }
  };

  const handleRejectOptional = () => {
    const essentialOnly = { essential: true, analytics: false, marketing: false };
    setPreferences(essentialOnly);
    saveConsent(essentialOnly);
    // Session-dismiss push — shows compact push banner on next visit
    sessionStorage.setItem('push_dismissed_session', '1');
    setMode('hidden');
  };

  const handleSavePreferences = () => {
    saveConsent(preferences);
    setMode('hidden');
    if (pushEnabled) {
      subscribeToPush();
    } else {
      sessionStorage.setItem('push_dismissed_session', '1');
    }
  };

  // ── Push-only banner handlers ─────────────────────────────────────────────

  const handlePushSubscribe = async () => {
    await subscribeToPush();
    setMode('hidden');
  };

  const handlePushLater = () => {
    sessionStorage.setItem('push_dismissed_session', '1');
    setMode('hidden');
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (mode === 'hidden') return null;

  // Compact push-only banner (returning visitors)
  if (mode === 'push_only') {
    return (
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-brand-purple/95 backdrop-blur-md border-t border-brand-neon/20 shadow-2xl">
        <div className="max-w-[1400px] mx-auto p-4 md:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 flex-1">
              <Image
                src="/pickleball-icon.png"
                width={28}
                height={28}
                alt="pickleball"
                className="flex-shrink-0 mt-0.5"
              />
              <div>
                <p className="text-white text-sm font-semibold mb-1">
                  {t('push.bannerTitle')}
                </p>
                <p className="text-white/60 text-xs leading-relaxed">
                  {t('push.bannerDesc')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={handlePushLater}
                className="px-4 py-2 border border-white/20 text-white/80 text-xs font-medium rounded-lg hover:border-white/40 hover:text-white transition-colors"
              >
                {t('push.later')}
              </button>
              <button
                onClick={handlePushSubscribe}
                disabled={pushLoading}
                className="px-5 py-2 bg-brand-neon text-brand-purple-dark font-bold text-xs rounded-lg hover:bg-brand-neon-dim transition-colors disabled:opacity-60"
              >
                {pushLoading ? '…' : t('push.subscribe')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Full banner (first visit) — cookies + push toggle
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-brand-purple/95 backdrop-blur-md border-t border-brand-neon/20 shadow-2xl">
      <div className="max-w-[1400px] mx-auto p-4 md:p-6">
        {/* Main row */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 flex-1">
            <Cookie size={22} className="text-brand-neon flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-white text-sm font-semibold mb-1">
                {t('cookie.title')}
              </p>
              <p className="text-white/60 text-xs leading-relaxed">
                {t('cookie.message')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => setShowDetails(!showDetails)}
              className="px-4 py-2 border border-white/20 text-white/80 text-xs font-medium rounded-lg hover:border-white/40 hover:text-white transition-colors flex items-center gap-1.5"
            >
              {t('cookie.customize')}
              {showDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            <button
              onClick={handleRejectOptional}
              className="px-4 py-2 border border-white/20 text-white/80 text-xs font-medium rounded-lg hover:border-white/40 hover:text-white transition-colors"
            >
              {t('cookie.rejectOptional')}
            </button>
            <button
              onClick={handleAcceptAll}
              className="px-5 py-2 bg-brand-neon text-brand-purple-dark font-bold text-xs rounded-lg hover:bg-brand-neon-dim transition-colors"
            >
              {t('cookie.acceptAll')}
            </button>
          </div>
        </div>

        {/* Expandable details */}
        {showDetails && (
          <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
            {/* Essential */}
            <div className="flex items-center justify-between bg-white/5 rounded-lg px-4 py-3">
              <div className="flex items-center gap-3">
                <Shield size={16} className="text-brand-neon" />
                <div>
                  <p className="text-white text-sm font-medium">{t('cookie.essential')}</p>
                  <p className="text-white/50 text-xs">{t('cookie.essentialDesc')}</p>
                </div>
              </div>
              <span className="text-brand-neon text-xs font-semibold uppercase tracking-wide">{t('cookie.alwaysActive')}</span>
            </div>

            {/* Analytics */}
            <div className="flex items-center justify-between bg-white/5 rounded-lg px-4 py-3">
              <div className="flex items-center gap-3">
                <BarChart3 size={16} className="text-blue-400" />
                <div>
                  <p className="text-white text-sm font-medium">{t('cookie.analytics')}</p>
                  <p className="text-white/50 text-xs">{t('cookie.analyticsDesc')}</p>
                </div>
              </div>
              <button
                onClick={() => setPreferences(p => ({ ...p, analytics: !p.analytics }))}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  preferences.analytics ? 'bg-brand-neon' : 'bg-white/20'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  preferences.analytics ? 'left-[22px]' : 'left-0.5'
                }`} />
              </button>
            </div>

            {/* Marketing */}
            <div className="flex items-center justify-between bg-white/5 rounded-lg px-4 py-3">
              <div className="flex items-center gap-3">
                <Megaphone size={16} className="text-orange-400" />
                <div>
                  <p className="text-white text-sm font-medium">{t('cookie.marketing')}</p>
                  <p className="text-white/50 text-xs">{t('cookie.marketingDesc')}</p>
                </div>
              </div>
              <button
                onClick={() => setPreferences(p => ({ ...p, marketing: !p.marketing }))}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  preferences.marketing ? 'bg-brand-neon' : 'bg-white/20'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  preferences.marketing ? 'left-[22px]' : 'left-0.5'
                }`} />
              </button>
            </div>

            {/* Push Notifications */}
            <div className="flex items-center justify-between bg-white/5 rounded-lg px-4 py-3">
              <div className="flex items-center gap-3">
                <Bell size={16} className="text-brand-neon" />
                <div>
                  <p className="text-white text-sm font-medium">{t('cookie.pushNotifications')}</p>
                  <p className="text-white/50 text-xs">{t('cookie.pushNotificationsDesc')}</p>
                </div>
              </div>
              <button
                onClick={() => setPushEnabled(p => !p)}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  pushEnabled ? 'bg-brand-neon' : 'bg-white/20'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  pushEnabled ? 'left-[22px]' : 'left-0.5'
                }`} />
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleSavePreferences}
                className="px-6 py-2 bg-brand-neon text-brand-purple-dark font-bold text-xs rounded-lg hover:bg-brand-neon-dim transition-colors"
              >
                {t('cookie.savePreferences')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
