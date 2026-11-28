import { NextResponse } from 'next/server';
import { DINK_MUSIC, type NowPlayingResponse, type NowPlayingTrack } from '@/lib/dink-music/config';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const LIVE365_API = `https://api.live365.com/station/${DINK_MUSIC.stationId}`;
const CACHE_TTL_MS = 15_000;

// Module-level cache (per server instance). Protects against rate limits and
// is the hook point for future audience metrics.
let cache: { at: number; data: NowPlayingResponse } | null = null;

function cleanStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

// Map a raw Live365 track object -> our minimal shape. We intentionally DROP
// amazon_store_url / apple_music_url (client forbids commercial links).
function mapTrack(raw: any): NowPlayingTrack | null {
  if (!raw) return null;
  const title = cleanStr(raw.title);
  const artist = cleanStr(raw.artist);
  if (!title && !artist) return null;
  return {
    title: title || 'DINK MUSIC',
    artist: artist || '',
    art: cleanStr(raw.art) || null,
  };
}

function mapResponse(json: any): NowPlayingResponse {
  const current = mapTrack(json?.['current-track']);
  const rawHistory: any[] = Array.isArray(json?.['last-played']) ? json['last-played'] : [];
  const history = rawHistory
    .map(mapTrack)
    .filter((t): t is NowPlayingTrack => t !== null)
    .slice(0, DINK_MUSIC.historyLimit);

  return {
    stationName: cleanStr(json?.name) || DINK_MUSIC.name,
    isPlaying: json?.is_playing !== false,
    listeners: typeof json?.listeners === 'number' ? json.listeners : null,
    logo: cleanStr(json?.logo) || cleanStr(json?.['station-logo']) || null,
    current,
    history,
  };
}

const FALLBACK: NowPlayingResponse = {
  stationName: DINK_MUSIC.name,
  isPlaying: true,
  listeners: null,
  logo: DINK_MUSIC.logoFallback,
  current: null,
  history: [],
};

export async function GET() {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL_MS) {
    return NextResponse.json(cache.data, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const res = await fetch(LIVE365_API, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      // Short timeout guard via AbortController
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Live365 ${res.status}`);
    const json = await res.json();
    const data = mapResponse(json);
    cache = { at: now, data };
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    // Never crash the player — return last known or a safe fallback.
    const data = cache?.data ?? FALLBACK;
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  }
}
