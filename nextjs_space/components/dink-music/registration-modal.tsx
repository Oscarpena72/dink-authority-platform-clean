"use client";
import React, { useEffect, useState, useCallback } from 'react';
import { X, Mail, Phone, Globe, CheckCircle2, Loader2, Music } from 'lucide-react';
import { DINK_MUSIC } from '@/lib/dink-music/config';
import { useLanguage } from '@/lib/i18n/language-context';

/**
 * DINK MUSIC — listener registration modal.
 * Gates the FIRST play. Collects email + country + dial code + phone, an
 * INDEPENDENT (not pre-checked) push-notification consent, and triggers email
 * verification. Free, no banking / no credit card. Uses the official logo and
 * the existing corporate colors. Fully isolated from the magazine's auth UI.
 */

interface MusicCountry {
  name: string;
  isoCode: string;
  dialCode: string;
  flag: string;
}

type View = 'form' | 'sent' | 'recover';

/** localStorage key holding the cross-context pending-claim token (iOS bridge). */
const PENDING_CLAIM_KEY = 'dink_music_pending_claim';

function storePendingClaim(token: unknown) {
  if (typeof token !== 'string' || !token) return;
  try {
    window.localStorage.setItem(PENDING_CLAIM_KEY, token);
  } catch {
    /* ignore */
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after the listener becomes verified (or access is restored). */
  onVerified: () => void;
  /** Lets the modal know the current verified state so it can auto-advance. */
  isVerified: boolean;
  /** Ask the provider to re-check listener status (polls /me). */
  refreshStatus: () => void;
}

export default function RegistrationModal({
  open,
  onClose,
  onVerified,
  isVerified,
  refreshStatus,
}: Props) {
  const { t } = useLanguage();
  const [countries, setCountries] = useState<MusicCountry[]>([]);
  const [view, setView] = useState<View>('form');
  const [email, setEmail] = useState('');
  const [isoCode, setIsoCode] = useState('');
  const [phone, setPhone] = useState('');
  const [pushOptIn, setPushOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const selected = countries.find((c) => c.isoCode === isoCode);
  const dialCode = selected?.dialCode ?? '';

  // Load active countries when the modal opens.
  useEffect(() => {
    if (!open) return;
    fetch('/api/dink-music/countries')
      .then((r) => r.json())
      .then((d) => {
        const list: MusicCountry[] = d.countries || [];
        setCountries(list);
        if (list.length && !isoCode) setIsoCode(list[0].isoCode);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Poll listener status while waiting for verification.
  useEffect(() => {
    if (!open || view !== 'sent') return;
    const id = setInterval(refreshStatus, 4000);
    return () => clearInterval(id);
  }, [open, view, refreshStatus]);

  // Cross-context bridge (iOS installed app ⟷ Safari): while waiting on the
  // "check your email" screen, ask /claim whether THIS client's registration has
  // been verified in another browser context. On success the server sets the
  // verified cookie HERE, so the installed app unlocks without re-registering.
  // Also fires when the app regains focus (the moment the user returns from
  // Safari). The verify-link redirect flow still works unchanged for same-context.
  useEffect(() => {
    if (!open || view !== 'sent') return;
    let stopped = false;
    const tryClaim = async () => {
      let token: string | null = null;
      try {
        token = window.localStorage.getItem(PENDING_CLAIM_KEY);
      } catch {
        /* ignore */
      }
      if (!token) return;
      try {
        const r = await fetch(`/api/dink-music/claim?t=${encodeURIComponent(token)}`, {
          cache: 'no-store',
        });
        const d = await r.json().catch(() => ({}));
        if (d.ready && !stopped) {
          try {
            window.localStorage.removeItem(PENDING_CLAIM_KEY);
          } catch {
            /* ignore */
          }
          refreshStatus();
          onVerified();
        }
      } catch {
        /* ignore — never block on the bridge */
      }
    };
    const id = setInterval(tryClaim, 6000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tryClaim();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', tryClaim);
    tryClaim();
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', tryClaim);
    };
  }, [open, view, refreshStatus, onVerified]);

  // When verified, advance.
  useEffect(() => {
    if (open && isVerified) onVerified();
  }, [open, isVerified, onVerified]);

  const reset = useCallback(() => {
    setView('form');
    setError(null);
    setPreviewUrl(null);
    setSubmitting(false);
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/dink-music/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          countryCode: isoCode,
          dialCode,
          phone,
          pushOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t('music.reg.errGeneric'));
        setSubmitting(false);
        return;
      }
      if (data.emailVerified) {
        refreshStatus();
        onVerified();
        return;
      }
      storePendingClaim(data.pendingClaim);
      if (data.previewVerifyUrl) setPreviewUrl(data.previewVerifyUrl);
      setView('sent');
    } catch {
      setError(t('music.reg.errNetwork'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/dink-music/me', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await res.json();
      if (data.restored) {
        refreshStatus();
        onVerified();
        return;
      }
      storePendingClaim(data.pendingClaim);
      if (data.previewVerifyUrl) setPreviewUrl(data.previewVerifyUrl);
      setView('sent');
    } catch {
      setError(t('music.reg.errNetwork'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="DINK MUSIC registration"
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Card */}
      <div
        className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-brand-neon/30 shadow-2xl"
        style={{ backgroundColor: DINK_MUSIC.brandColor }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-full p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X size={20} />
        </button>

        {/* Header / branding */}
        <div className="px-6 pt-7 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(57,255,20,0.12)' }}>
            {/* Official logo (falls back to an icon if the asset is unavailable) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={DINK_MUSIC.logoFallback}
              alt="DINK MUSIC"
              className="h-10 w-10 rounded-full object-cover"
              onError={(ev) => {
                (ev.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          <h2 className="text-xl font-extrabold uppercase tracking-wider text-white">
            {DINK_MUSIC.name}
          </h2>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest" style={{ color: DINK_MUSIC.accentColor }}>
            {DINK_MUSIC.tagline}
          </p>
        </div>

        {view === 'form' && (
          <form onSubmit={handleRegister} className="px-6 pb-6 pt-4">
            {/* Marketing copy (required) */}
            <div className="mb-5 rounded-xl border border-white/10 bg-white/5 p-4 text-center">
              <p className="text-lg font-black" style={{ color: DINK_MUSIC.accentColor }}>
                {t('music.reg.freeMusic')}
              </p>
              <p className="mt-1 text-sm font-semibold text-white">{t('music.reg.registerOnce')}</p>
              <p className="mt-1 text-xs text-white/70">{t('music.reg.lifestyle')}</p>
              <p className="mt-2 text-[11px] font-medium text-white/50">
                {t('music.reg.noBanking')}
              </p>
            </div>

            {error && (
              <p className="mb-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>
            )}

            {/* Email */}
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
              {t('music.reg.email')}
            </label>
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3">
              <Mail size={16} className="text-white/40" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="w-full bg-transparent py-2.5 text-sm text-white placeholder-white/30 outline-none"
              />
            </div>

            {/* Country */}
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
              {t('music.reg.country')}
            </label>
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3">
              <Globe size={16} className="text-white/40" />
              <select
                required
                value={isoCode}
                onChange={(e) => setIsoCode(e.target.value)}
                className="w-full bg-transparent py-2.5 text-sm text-white outline-none [&>option]:text-black"
              >
                {countries.length === 0 && <option value="">{t('music.reg.loading')}</option>}
                {countries.map((c) => (
                  <option key={c.isoCode} value={c.isoCode}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Phone */}
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60">
              {t('music.reg.phone')}
            </label>
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3">
              <Phone size={16} className="text-white/40" />
              <span className="whitespace-nowrap text-sm font-semibold text-white/80">{dialCode}</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="305 555 1234"
                className="w-full bg-transparent py-2.5 text-sm text-white placeholder-white/30 outline-none"
              />
            </div>

            {/* Push consent — INDEPENDENT, not pre-checked */}
            <label className="mb-5 flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={pushOptIn}
                onChange={(e) => setPushOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[#39FF14]"
              />
              <span className="text-xs leading-snug text-white/70">
                {t('music.reg.pushConsent')}
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-bold uppercase tracking-wide transition-opacity disabled:opacity-60"
              style={{ backgroundColor: DINK_MUSIC.accentColor, color: DINK_MUSIC.brandColor }}
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <Music size={16} />}
              {submitting ? t('music.reg.submitting') : t('music.reg.submit')}
            </button>

            <button
              type="button"
              onClick={() => {
                reset();
                setView('recover');
              }}
              className="mt-3 w-full text-center text-xs text-white/50 underline-offset-2 hover:text-white/80 hover:underline"
            >
              {t('music.reg.recoverLink')}
            </button>
          </form>
        )}

        {view === 'recover' && (
          <form onSubmit={handleRecover} className="px-6 pb-6 pt-4">
            <p className="mb-4 text-center text-sm text-white/70">
              {t('music.reg.recoverIntro')}
            </p>
            {error && (
              <p className="mb-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>
            )}
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3">
              <Mail size={16} className="text-white/40" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="w-full bg-transparent py-2.5 text-sm text-white placeholder-white/30 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-bold uppercase tracking-wide transition-opacity disabled:opacity-60"
              style={{ backgroundColor: DINK_MUSIC.accentColor, color: DINK_MUSIC.brandColor }}
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : null}
              {t('music.reg.recoverSubmit')}
            </button>
            <button
              type="button"
              onClick={() => {
                reset();
                setView('form');
              }}
              className="mt-3 w-full text-center text-xs text-white/50 hover:text-white/80 hover:underline"
            >
              {t('music.reg.backToReg')}
            </button>
          </form>
        )}

        {view === 'sent' && (
          <div className="px-6 pb-7 pt-4 text-center">
            <CheckCircle2 size={44} className="mx-auto mb-3" style={{ color: DINK_MUSIC.accentColor }} />
            <h3 className="text-lg font-bold text-white">Check your email!</h3>
            <p className="mt-2 text-sm text-white/70">
              We&apos;ve sent you a confirmation link. Please check your inbox and spam or junk folder. Confirm your email and return to DINK MUSIC to enjoy free music 24/7.
            </p>

            {/* Preview-only testing aid (never shown in production). */}
            {previewUrl && (
              <div className="mt-4 rounded-lg border border-dashed border-brand-neon/40 bg-brand-neon/5 p-3 text-left">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-brand-neon">
                  {t('music.reg.previewOnly')}
                </p>
                <a
                  href={previewUrl}
                  className="break-all text-xs text-brand-neon underline"
                >
                  {previewUrl}
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                reset();
                setView('form');
              }}
              className="mt-5 w-full text-center text-xs text-white/50 hover:text-white/80 hover:underline"
            >
              {t('music.reg.useDifferent')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
