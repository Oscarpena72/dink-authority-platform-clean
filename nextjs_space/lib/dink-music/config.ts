/**
 * DINK MUSIC — THE SOUND OF PICKLEBALL
 *
 * Single source of truth for the radio integration. Everything about the
 * station lives here so the player can later be reused on dinkmusic.com or
 * pointed at another provider by editing ONLY this file.
 *
 * Live365 station: a45121 (official resources provided by the client).
 */

export const DINK_MUSIC = {
  stationId: 'a45121',
  name: 'DINK MUSIC',
  tagline: 'THE SOUND OF PICKLEBALL',

  // Official Live365 resources (provided by the client)
  // Direct MP3 stream — HTTPS, CORS already authorises dinkauthoritymagazine.com.
  streamUrl: 'https://streaming.live365.com/a45121',
  // HLS fallback (useful on some iOS configurations).
  hlsUrl: 'https://streaming.live365.com/a45121/playlist.m3u8',
  // Official Live365 embed player (fallback if a custom player is ever disallowed).
  embedPlayerUrl: 'https://live365.com/embeds/v1/player/a45121?s=md&m=dark&c=mp3',
  // Public station profile.
  profileUrl: 'https://live365.com/station/DINK-MUSIC-a45121',

  // Internal now-playing proxy (server route that caches the Live365 API).
  nowPlayingApi: '/api/dink-music/now-playing',

  // Branding
  brandColor: '#090426', // brand-purple
  accentColor: '#39FF14', // brand-neon
  logoFallback: 'https://media.live365.com/download/6127d8b8-25a6-44d6-a4cb-bbd103750ce2.png',
  coverFallback: 'https://media.live365.com/download/25c4a87d-b360-4418-906b-594d36dd5f64.png',

  // Share target. Points at the magazine today; switch to dinkmusic.com when ready.
  shareUrl: 'https://dinkauthoritymagazine.com',

  // Behaviour
  nowPlayingPollMs: 20000, // poll metadata every 20s while active
  historyLimit: 8,

  // Feature flags.
  // Phase 2 (approved): the first play is gated behind listener registration +
  // email verification. Flip to false to fully disable the gate (reversible).
  requireRegistration: true,

  // Heartbeat cadence for playback statistics (effective-play only).
  heartbeatMs: 15000,
} as const;

export type NowPlayingTrack = {
  title: string;
  artist: string;
  art: string | null;
};

export type NowPlayingResponse = {
  stationName: string;
  isPlaying: boolean;
  listeners: number | null;
  logo: string | null;
  current: NowPlayingTrack | null;
  history: NowPlayingTrack[];
};
