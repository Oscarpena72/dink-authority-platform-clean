/**
 * DINK MUSIC — playback heartbeat (public).
 * The player posts a heartbeat while audio is ACTUALLY playing. Each confirmed
 * interval is ADDED to the session's durationSec, so an abrupt disconnect can
 * only ever UNDER-count (never inflate) the stats. Sessions are keyed by a
 * client-generated clientKey; BroadcastChannel already guarantees a single
 * playing tab, which de-duplicates multi-tab playback.
 *
 * Audio continuity is never affected: this endpoint is fire-and-forget on the
 * client and failures are ignored there.
 *
 * NOTE: browser timers are throttled/suspended when a tab is backgrounded on
 * mobile (iOS/Android), so background listening time may be under-counted. This
 * is an accepted measurement limitation — audio keeps playing regardless.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { LISTENER_COOKIE, verifyListenerCookie, deviceFromUserAgent } from '@/lib/dink-music/listener';
import { rateLimit, clientIp } from '@/lib/dink-music/rate-limit';

export const dynamic = 'force-dynamic';

const MAX_INTERVAL_SEC = 60; // clamp to avoid any single inflated interval

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    // Generous limit: heartbeats are frequent but cheap. 120/min/IP.
    if (!rateLimit(`${ip}:dm-beat`, 120, 60 * 1000)) {
      return NextResponse.json({ ok: false }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const clientKey = String(body.clientKey ?? '').trim();
    let intervalSec = Number(body.intervalSec ?? 0);
    if (!clientKey || clientKey.length > 100) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    if (!Number.isFinite(intervalSec) || intervalSec < 0) intervalSec = 0;
    if (intervalSec > MAX_INTERVAL_SEC) intervalSec = MAX_INTERVAL_SEC;

    // Resolve listener (optional — anonymous sessions are allowed but gated UI
    // means this is normally a registered listener).
    const payload = verifyListenerCookie(req.cookies.get(LISTENER_COOKIE)?.value);
    let listenerId: string | null = null;
    let country: string | null = null;
    if (payload) {
      const l = await prisma.musicListener.findUnique({
        where: { id: payload.id },
        select: { id: true, countryCode: true },
      });
      if (l) {
        listenerId = l.id;
        country = l.countryCode;
      }
    }
    const device = deviceFromUserAgent(req.headers.get('user-agent'));

    await prisma.musicPlaySession.upsert({
      where: { clientKey },
      update: {
        lastHeartbeatAt: new Date(),
        durationSec: { increment: Math.round(intervalSec) },
        closed: false,
        ...(listenerId ? { listenerId } : {}),
      },
      create: {
        clientKey,
        listenerId,
        device,
        country,
        durationSec: Math.round(intervalSec),
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('[DinkMusic heartbeat POST] error:', err?.message);
    // Never surface errors that could disrupt the client; audio must continue.
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
