"use client";
import React from 'react';
import { useDinkMusic } from './dink-music-context';
import { Equalizer } from './dink-music-player';
import { useLanguage } from '@/lib/i18n/language-context';
import { DINK_MUSIC } from '@/lib/dink-music/config';

/**
 * Prominent header button, placed immediately to the right of the logo on both
 * desktop and mobile (outside the dropdown menu). Clearly marks the station as
 * FREE and 24/7. First click opens + starts the player (user action only — no
 * autoplay). Later clicks expand the player.
 */
export default function DinkMusicButton() {
  const { isActive, isPlaying, requestPlay, expand } = useDinkMusic();
  const { t } = useLanguage();

  const handleClick = () => {
    // First interaction goes through the registration gate (requestPlay); once
    // active, the button just expands the existing player (audio untouched).
    if (!isActive) requestPlay();
    else expand();
  };

  return (
    <button
      onClick={handleClick}
      aria-label={`${DINK_MUSIC.name} — ${t('music.listen')} ${t('music.free24')}`}
      className="group flex flex-shrink-0 items-center gap-1.5 rounded-full border border-brand-neon/70 bg-brand-neon/10 px-2.5 py-1.5 transition-all hover:bg-brand-neon/20 md:gap-2 md:px-3"
    >
      <Equalizer active={isActive && isPlaying} className="text-brand-neon" />
      <span className="flex flex-col items-start leading-none">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white md:text-[13px]">{DINK_MUSIC.name}</span>
        <span className="mt-[2px] text-[8px] font-semibold uppercase tracking-wider text-brand-neon md:text-[9px]">{t('music.free24')}</span>
      </span>
    </button>
  );
}
