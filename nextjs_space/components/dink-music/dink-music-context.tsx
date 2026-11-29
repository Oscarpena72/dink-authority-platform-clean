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
import RegistrationModal from './registration-modal';
import { setDinkMusicPushTag } from '@/components/onesignal-provider';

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
  // ── DINK MUSIC Phase 2: listener identity (separate from the audio engine) ──
  listenerRegistered: boolean;
  listenerVerified: boolean;
  /** DINK MUSIC push consent for the current listener (independent of editorial). */
  pushOptIn: boolean;
  /** Toggle DINK MUSIC push consent on/off (persists + updates OneSignal tag). */
  setListenerPushOptIn: (v: boolean) => void;
  showRegistration: boolean;
  setShowRegistration: (v: boolean) => void;
  /** Gate-aware entry point: opens the player if allowed, else asks to register. */
  requestPlay: () => void;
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
  listenerRegistered: false,
  listenerVerified: false,
  pushOptIn: false,
  setListenerPushOptIn: noop,
  showRegistration: false,
  setShowRegistration: noop,
  requestPlay: noop,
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

  // ── Phase 2: listener identity (kept entirely separate from the audio engine) ──
  const [listenerRegistered, setListenerRegistered] = useState(false);
  const [listenerVerified, setListenerVerified] = useState(false);
  const [pushOptIn, setPushOptIn] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const clientKeyRef = useRef<string | null>(null);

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

  // ── Phase 2: listener status + gate-aware entry point ──
  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/dink-music/me', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setListenerRegistered(!!data.registered);
      setListenerVerified(!!data.emailVerified);
      setPushOptIn(!!data.pushOptIn);
    } catch {
      /* ignore — never block playback on status checks */
    }
  }, []);

  // ── Phase 2: toggle DINK MUSIC push consent (independent of editorial push) ──
  // Persists the choice server-side (PATCH /me) and reflects it on the device's
  // OneSignal segmentation tag. Optimistic UI; reverts on failure.
  const setListenerPushOptIn = useCallback(async (next: boolean) => {
    setPushOptIn(next);
    // Update the OneSignal segmentation tag (no-op outside production).
    setDinkMusicPushTag(next);
    try {
      const res = await fetch('/api/dink-music/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pushOptIn: next }),
      });
      if (!res.ok) {
        setPushOptIn(!next); // revert on failure
        setDinkMusicPushTag(!next);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (typeof data.pushOptIn === 'boolean') setPushOptIn(data.pushOptIn);
    } catch {
      setPushOptIn(!next); // revert on network error
      setDinkMusicPushTag(!next);
    }
  }, []);

  // Load listener status once on mount (does not start audio).
  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  // If the user returns from the email link (?dink_music_verify=ok), re-check.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    if (p.get('dink_music_verify') === 'ok') {
      refreshStatus();
    }
  }, [refreshStatus]);

  // Cross-context bridge (iOS installed app ⟷ Safari): on iOS the verification
  // link opens in Safari, whose verified cookie never reaches the installed app.
  // If THIS client started a registration it holds a signed pending-claim token
  // in localStorage; when the app (re)gains focus we ask /claim to issue the
  // verified cookie HERE if the email has since been verified. This makes the
  // installed app recognize verification automatically, with no re-registration.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (listenerVerified) return;
    let stopped = false;
    const tryClaim = async () => {
      let token: string | null = null;
      try {
        token = window.localStorage.getItem('dink_music_pending_claim');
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
            window.localStorage.removeItem('dink_music_pending_claim');
          } catch {
            /* ignore */
          }
          refreshStatus();
        }
      } catch {
        /* ignore — never block playback on the bridge */
      }
    };
    tryClaim();
    const onVisible = () => {
      if (document.visibilityState === 'visible') tryClaim();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', tryClaim);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', tryClaim);
    };
  }, [listenerVerified, refreshStatus]);

  const requestPlay = useCallback(() => {
    // Registration gate: first play requires a verified listener. The audio
    // engine itself is untouched — we only decide whether to open() or prompt.
    if (DINK_MUSIC.requireRegistration && !listenerVerified) {
      setShowRegistration(true);
      return;
    }
    open();
  }, [listenerVerified, open]);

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

  // ── Phase 2: playback heartbeats (effective-play only) ──
  // Counts only while audio is ACTUALLY playing; stops on pause/close. Each
  // confirmed interval is added server-side, so a disconnect never inflates the
  // count, and it is fully fire-and-forget: a failed beat never affects audio.
  //
  // Recording is intentionally tied to real playback (`isPlaying`), NOT to the
  // client's `listenerVerified` React state. The registration gate is already
  // enforced up front by requestPlay(), so audio can only ever start for a
  // verified listener. Coupling the heartbeat to the client state instead broke
  // analytics whenever audio was playing while that state was not (yet) resolved
  // on the client — e.g. a second device, a different preview URL where the
  // host-only cookie does not carry over, or verification completing after an
  // async request. The server resolves the listener from the signed cookie on
  // every beat, so attribution is preserved whenever the cookie is present.
  useEffect(() => {
    if (!isPlaying) return;

    if (!clientKeyRef.current) {
      clientKeyRef.current =
        (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
          ? crypto.randomUUID()
          : `ck-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    const key = clientKeyRef.current;
    const intervalSec = Math.round(DINK_MUSIC.heartbeatMs / 1000);

    const beat = (sec: number) => {
      fetch('/api/dink-music/stats/heartbeat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clientKey: key, intervalSec: sec }),
        keepalive: true,
      }).catch(() => {});
    };

    // Register the session immediately with 0 added time (no inflation),
    // then add one confirmed interval on every subsequent tick.
    beat(0);
    const id = setInterval(() => beat(intervalSec), DINK_MUSIC.heartbeatMs);
    return () => clearInterval(id);
  }, [isPlaying]);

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
    listenerRegistered,
    listenerVerified,
    pushOptIn,
    setListenerPushOptIn,
    showRegistration,
    setShowRegistration,
    requestPlay,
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
      <RegistrationModal
        open={showRegistration}
        onClose={() => setShowRegistration(false)}
        onVerified={() => {
          setShowRegistration(false);
          setListenerVerified(true);
          setListenerRegistered(true);
          // Satisfy the gate → start playback now.
          open();
        }}
        isVerified={listenerVerified}
        refreshStatus={refreshStatus}
      />
    </DinkMusicContext.Provider>
  );
}

export function useDinkMusic() {
  return useContext(DinkMusicContext);
}
