"use client";
import React from 'react';
import Image from 'next/image';
import { Play, Pause, X, ChevronUp, ChevronDown, Share2, Volume2, Loader2, Check, Bell, BellOff } from 'lucide-react';
import { useDinkMusic } from './dink-music-context';
import { useLanguage } from '@/lib/i18n/language-context';
import { DINK_MUSIC } from '@/lib/dink-music/config';

/** Animated 3-bar equalizer. Bars animate only when `active`. */
export function Equalizer({ active, className = '' }: { active: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-end gap-[2px] h-3 ${className}`} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-[3px] bg-current rounded-sm"
          style={{
            height: active ? undefined : '40%',
            animation: active ? `dinkEq 0.9s ease-in-out ${i * 0.18}s infinite` : 'none',
          }}
        />
      ))}
    </span>
  );
}

function LivePill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wider text-white">
      <span className="h-[5px] w-[5px] rounded-full bg-white animate-pulse" />
      {label}
    </span>
  );
}

export default function DinkMusicPlayer() {
  const {
    isActive, isPlaying, isBuffering, volume, isExpanded, isIOS,
    nowPlaying, stationLogo, history, linkCopied,
    toggle, close, setVolume, expand, minimize, share,
    listenerVerified, pushOptIn, setListenerPushOptIn,
  } = useDinkMusic();
  const { t } = useLanguage();

  if (!isActive) return null;

  const title = nowPlaying?.title || DINK_MUSIC.name;
  const artist = nowPlaying?.artist || t('music.live');
  const cover = nowPlaying?.art || DINK_MUSIC.coverFallback;

  const PlayPauseBtn = ({ size = 18 }: { size?: number }) => (
    <button
      onClick={toggle}
      aria-label={isPlaying ? t('music.pause') : t('music.play')}
      className="flex items-center justify-center rounded-full bg-brand-neon text-brand-purple hover:bg-brand-neon-dim transition-colors"
      style={{ width: size + 18, height: size + 18 }}
    >
      {isBuffering ? <Loader2 size={size} className="animate-spin" /> : isPlaying ? <Pause size={size} /> : <Play size={size} className="ml-[2px]" />}
    </button>
  );

  const VolumeControl = () =>
    isIOS ? null : (
      <div className="flex items-center gap-1.5">
        <Volume2 size={16} className="text-white/70 flex-shrink-0" />
        <input
          type="range" min={0} max={1} step={0.01} value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          aria-label={t('music.volume')}
          className="dink-music-range h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/25 accent-brand-neon"
        />
      </div>
    );

  return (
    <>
      {/* styles for equalizer + range */}
      <style jsx global>{`
        @keyframes dinkEq {
          0%, 100% { height: 30%; }
          50% { height: 100%; }
        }
        .dink-music-range::-webkit-slider-thumb {
          -webkit-appearance: none; appearance: none;
          width: 12px; height: 12px; border-radius: 9999px; background: ${DINK_MUSIC.accentColor}; cursor: pointer;
        }
        .dink-music-range::-moz-range-thumb {
          width: 12px; height: 12px; border: none; border-radius: 9999px; background: ${DINK_MUSIC.accentColor}; cursor: pointer;
        }
      `}</style>

      <div
        className="fixed left-3 bottom-3 z-[70] w-[min(92vw,360px)] font-body"
        role="region"
        aria-label="DINK MUSIC player"
      >
        {isExpanded ? (
          /* ===== EXPANDED ===== */
          <div className="overflow-hidden rounded-2xl border border-brand-neon/30 bg-brand-purple shadow-2xl shadow-black/50">
            {/* header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Equalizer active={isPlaying} className="text-brand-neon" />
                <span className="truncate text-[11px] font-bold uppercase tracking-wider text-white">{DINK_MUSIC.name}</span>
                <span className="text-[9px] font-semibold uppercase tracking-wider text-brand-neon">{t('music.free24')}</span>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={minimize} aria-label={t('music.minimize')} className="rounded p-1 text-white/70 hover:text-brand-neon hover:bg-white/5">
                  <ChevronDown size={18} />
                </button>
                <button onClick={close} aria-label={t('music.close')} className="rounded p-1 text-white/70 hover:text-red-400 hover:bg-white/5">
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* cover + current track */}
            <div className="px-4 pt-4">
              <div className="relative mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-xl bg-brand-purple-light">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cover} alt={title} className="h-full w-full object-cover" />
              </div>
              <div className="mt-3 text-center">
                <div className="flex items-center justify-center gap-2">
                  <LivePill label={t('music.live')} />
                </div>
                <h3 className="mt-1.5 line-clamp-2 text-base font-bold text-white">{title}</h3>
                {artist && <p className="text-sm text-white/60">{artist}</p>}
              </div>
            </div>

            {/* controls */}
            <div className="flex items-center justify-between gap-3 px-4 py-4">
              <PlayPauseBtn size={22} />
              <VolumeControl />
              <button
                onClick={share}
                aria-label={t('music.share')}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:border-brand-neon hover:text-brand-neon transition-colors"
              >
                {linkCopied ? <Check size={15} /> : <Share2 size={15} />}
                <span className="hidden sm:inline">{linkCopied ? t('music.linkCopied') : t('music.share')}</span>
              </button>
            </div>

            {/* DINK MUSIC notifications — opt in/out any time after registering.
                Independent of the magazine's editorial notifications. */}
            {listenerVerified && (
              <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {pushOptIn ? (
                    <Bell size={16} className="flex-shrink-0 text-brand-neon" />
                  ) : (
                    <BellOff size={16} className="flex-shrink-0 text-white/50" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{t('music.notifications')}</p>
                    <p className="truncate text-[11px] text-white/50">{t('music.notificationsHint')}</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={pushOptIn}
                  aria-label={t('music.notifications')}
                  onClick={() => setListenerPushOptIn(!pushOptIn)}
                  className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${pushOptIn ? 'bg-brand-neon' : 'bg-white/20'}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${pushOptIn ? 'translate-x-4' : 'translate-x-0.5'}`}
                  />
                </button>
              </div>
            )}

            {/* history */}
            {history.length > 0 && (
              <div className="max-h-44 overflow-y-auto border-t border-white/10 px-4 py-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-white/40">{t('music.recentlyPlayed')}</p>
                <ul className="space-y-2">
                  {history.map((trk, i) => (
                    <li key={i} className="flex items-center gap-2.5">
                      <div className="h-8 w-8 flex-shrink-0 overflow-hidden rounded bg-brand-purple-light">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {trk.art ? <img src={trk.art} alt="" className="h-full w-full object-cover" /> : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white/90">{trk.title}</p>
                        <p className="truncate text-[11px] text-white/50">{trk.artist}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-white/10 px-4 py-2 text-center text-[10px] text-white/35">{t('music.poweredBy')}</div>
          </div>
        ) : (
          /* ===== MINIMIZED ===== */
          <div className="flex items-center gap-2.5 rounded-full border border-brand-neon/30 bg-brand-purple py-1.5 pl-1.5 pr-2.5 shadow-2xl shadow-black/50">
            <div className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded-full bg-brand-purple-light">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stationLogo} alt={DINK_MUSIC.name} className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <LivePill label={t('music.live')} />
                <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-brand-neon">{DINK_MUSIC.name}</span>
              </div>
              <p className="truncate text-xs font-semibold text-white">{title}{artist && nowPlaying ? ` · ${artist}` : ''}</p>
            </div>
            <PlayPauseBtn size={16} />
            {!isIOS && (
              <button onClick={() => setVolume(volume > 0 ? 0 : 1)} aria-label={t('music.volume')} className="hidden sm:block rounded p-1 text-white/60 hover:text-brand-neon">
                <Volume2 size={16} />
              </button>
            )}
            <button onClick={expand} aria-label={t('music.expand')} className="rounded p-1 text-white/60 hover:text-brand-neon">
              <ChevronUp size={18} />
            </button>
            <button onClick={close} aria-label={t('music.close')} className="rounded p-1 text-white/60 hover:text-red-400">
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
