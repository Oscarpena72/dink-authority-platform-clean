"use client";
import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { DINK_MUSIC, type NowPlayingResponse, type NowPlayingTrack } from '@/lib/dink-music/config';
import DinkMusicPlayer from './dink-music-player';

interface DinkMusicContextType {
  isActive: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  volume: number;
  isExpanded: boolean;
  isIOS: boolean;
  nowPlaying: NowPlayingTrack | null;
  stationLogo: string;
  listeners: number | null;
  history: NowPlayingTrack[];
  linkCopied: boolean;
  open: () => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  close: () => void;
  setVolume: (v: number) => void;
  expand: () => void;
  minimize: () => void;
  toggleExpand: () => void;
  share: () => void;
}

const noop = () => {};
const DinkMusicContext = createContext<DinkMusicContextType>({
  isActive: false,
  isPlaying: false,
  isBuffering: false,
  volume: 1,
  isExpanded: false,
  isIOS: false,
  nowPlaying: null,
  stationLogo: DINK_MUSIC.logoFallback,
  listeners: null,
  history: [],
  linkCopied: false,
  open: noop,
  play: noop,
  pause: noop,
  toggle: noop,
  close: noop,
  setVolume: noop,
  expand: noop,
  minimize: noop,
  toggleExpand: noop,
  share: noop,
});

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iOSDevice = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports as Mac; detect touch Macs too.
  const iPadOS = ua.includes('Macintosh') && 'ontouchend' in document;
  return iOSDevice || iPadOS;
}

export function DinkMusicProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlayingTrack | null>(null);
  const [stationLogo, setStationLogo] = useState<string>(DINK_MUSIC.logoFallback);
  const [listeners, setListeners] = useState<number | null>(null);
  const [history, setHistory] = useState<NowPlayingTrack[]>([]);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    setIsIOS(detectIOS());
    // Cross-tab anti-duplicate channel.
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const ch = new BroadcastChannel('dink-music');
      ch.onmessage = (e) => {
        if (e?.data?.type === 'play') {
          // Another tab started playing → pause this one.
          const a = audioRef.current;
          if (a && !a.paused) {
            a.pause();
            setIsPlaying(false);
          }
        }
      };
      channelRef.current = ch;
    }
    return () => {
      channelRef.current?.close();
      if (pollRef.current) clearInterval(pollRef.current);
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
    };
  }, []);

  const ensureAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const a = new Audio();
      a.preload = 'none';
      a.crossOrigin = 'anonymous';
      a.volume = volume;
      a.addEventListener('playing', () => {
        setIsPlaying(true);
        setIsBuffering(false);
      });
      a.addEventListener('pause', () => setIsPlaying(false));
      a.addEventListener('waiting', () => setIsBuffering(true));
      a.addEventListener('stalled', () => setIsBuffering(true));
      a.addEventListener('error', () => {
        // Attempt one live re-attach shortly after an error.
        if (reconnectRef.current) clearTimeout(reconnectRef.current);
        reconnectRef.current = setTimeout(() => {
          const au = audioRef.current;
          if (au) {
            au.src = `${DINK_MUSIC.streamUrl}?t=${Date.now()}`;
            au.play().catch(() => {});
          }
        }, 2500);
      });
      audioRef.current = a;
    }
    return audioRef.current;
  }, [volume]);

  const fetchNowPlaying = useCallback(async () => {
    try {
      const res = await fetch(DINK_MUSIC.nowPlayingApi, { cache: 'no-store' });
      if (!res.ok) return;
      const data: NowPlayingResponse = await res.json();
      setNowPlaying(data.current);
      setHistory(data.history || []);
      setListeners(data.listeners);
      if (data.logo) setStationLogo(data.logo);
    } catch {
      /* ignore — player keeps working without metadata */
    }
  }, []);

  const startPolling = useCallback(() => {
    fetchNowPlaying();
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(fetchNowPlaying, DINK_MUSIC.nowPlayingPollMs);
  }, [fetchNowPlaying]);

  const updateMediaSession = useCallback((track: NowPlayingTrack | null) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const art = track?.art || DINK_MUSIC.coverFallback;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (navigator as any).mediaSession.metadata = new (window as any).MediaMetadata({
        title: track?.title || DINK_MUSIC.name,
        artist: track?.artist || DINK_MUSIC.tagline,
        album: DINK_MUSIC.name,
        artwork: [
          { src: art, sizes: '512x512', type: 'image/png' },
        ],
      });
    } catch {
      /* ignore */
    }
  }, []);

  const play = useCallback(() => {
    const a = ensureAudio();
    // Always join the LIVE edge (avoid resuming a stale buffered position).
    a.src = `${DINK_MUSIC.streamUrl}?t=${Date.now()}`;
    a.volume = volume;
    setIsBuffering(true);
    a.play()
      .then(() => {
        setIsPlaying(true);
        // Tell other tabs to stop.
        channelRef.current?.postMessage({ type: 'play' });
      })
      .catch(() => {
        setIsBuffering(false);
        setIsPlaying(false);
      });
    startPolling();
  }, [ensureAudio, volume, startPolling]);

  const pause = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      // Detach source so we stop downloading data while paused.
      a.removeAttribute('src');
      a.load();
    }
    setIsPlaying(false);
    setIsBuffering(false);
  }, []);

  const open = useCallback(() => {
    setIsActive(true);
    play();
  }, [play]);

  const toggle = useCallback(() => {
    if (isPlaying) pause();
    else play();
  }, [isPlaying, pause, play]);

  const close = useCallback(() => {
    pause();
    setIsActive(false);
    setIsExpanded(false);
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [pause]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.min(1, Math.max(0, v));
    setVolumeState(clamped);
    if (audioRef.current) audioRef.current.volume = clamped;
  }, []);

  const expand = useCallback(() => setIsExpanded(true), []);
  const minimize = useCallback(() => setIsExpanded(false), []);
  const toggleExpand = useCallback(() => setIsExpanded((v) => !v), []);

  const share = useCallback(async () => {
    const shareData: ShareData = {
      title: `${DINK_MUSIC.name} — ${DINK_MUSIC.tagline}`,
      text: `${DINK_MUSIC.name} — ${DINK_MUSIC.tagline}`,
      url: DINK_MUSIC.shareUrl,
    };
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (typeof navigator !== 'undefined' && (navigator as any).share) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (navigator as any).share(shareData);
        return;
      }
    } catch {
      /* user cancelled or failed — fall through to copy */
    }
    try {
      await navigator.clipboard.writeText(DINK_MUSIC.shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }, []);

  // Keep Media Session in sync with metadata + playback state.
  useEffect(() => {
    if (!isActive) return;
    updateMediaSession(nowPlaying);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ms: any = (navigator as any).mediaSession;
        ms.setActionHandler('play', () => play());
        ms.setActionHandler('pause', () => pause());
        ms.playbackState = isPlaying ? 'playing' : 'paused';
      } catch {
        /* ignore */
      }
    }
  }, [isActive, isPlaying, nowPlaying, updateMediaSession, play, pause]);

  const value: DinkMusicContextType = {
    isActive,
    isPlaying,
    isBuffering,
    volume,
    isExpanded,
    isIOS,
    nowPlaying,
    stationLogo,
    listeners,
    history,
    linkCopied,
    open,
    play,
    pause,
    toggle,
    close,
    setVolume,
    expand,
    minimize,
    toggleExpand,
    share,
  };

  return (
    <DinkMusicContext.Provider value={value}>
      {children}
      <DinkMusicPlayer />
    </DinkMusicContext.Provider>
  );
}

export function useDinkMusic() {
  return useContext(DinkMusicContext);
}
