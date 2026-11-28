/**
 * DINK MUSIC — admin analytics (protected).
 * Aggregates listener + playback-session data for the admin dashboard and the
 * audience-analytics view. No PII is returned here — only counts and totals.
 */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireMusicAdmin } from '@/lib/dink-music/admin-guard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = await requireMusicAdmin();
  if (!guard.ok) {
    return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  }

  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalListeners,
      verifiedListeners,
      pushOptIns,
      newListeners24h,
      newListeners7d,
      totalSessions,
      durationAgg,
      activeSessions,
      byCountryRaw,
      byDeviceRaw,
    ] = await Promise.all([
      prisma.musicListener.count(),
      prisma.musicListener.count({ where: { emailVerified: true } }),
      prisma.musicListener.count({ where: { pushOptIn: true } }),
      prisma.musicListener.count({ where: { createdAt: { gte: dayAgo } } }),
      prisma.musicListener.count({ where: { createdAt: { gte: weekAgo } } }),
      prisma.musicPlaySession.count(),
      prisma.musicPlaySession.aggregate({ _sum: { durationSec: true } }),
      prisma.musicPlaySession.count({ where: { lastHeartbeatAt: { gte: new Date(now.getTime() - 60 * 1000) }, closed: false } }),
      prisma.musicPlaySession.groupBy({ by: ['country'], _count: { _all: true }, _sum: { durationSec: true } }),
      prisma.musicPlaySession.groupBy({ by: ['device'], _count: { _all: true }, _sum: { durationSec: true } }),
    ]);

    const totalSeconds = durationAgg._sum.durationSec ?? 0;

    const byCountry = byCountryRaw
      .map((r) => ({ country: r.country ?? 'Unknown', sessions: r._count._all, seconds: r._sum.durationSec ?? 0 }))
      .sort((a, b) => b.seconds - a.seconds);
    const byDevice = byDeviceRaw
      .map((r) => ({ device: r.device ?? 'unknown', sessions: r._count._all, seconds: r._sum.durationSec ?? 0 }))
      .sort((a, b) => b.seconds - a.seconds);

    return NextResponse.json({
      listeners: {
        total: totalListeners,
        verified: verifiedListeners,
        unverified: totalListeners - verifiedListeners,
        pushOptIns,
        new24h: newListeners24h,
        new7d: newListeners7d,
      },
      playback: {
        totalSessions,
        totalSeconds,
        totalHours: Math.round((totalSeconds / 3600) * 10) / 10,
        activeNow: activeSessions,
        byCountry,
        byDevice,
      },
    });
  } catch (err: any) {
    console.error('[DinkMusic admin analytics] error:', err?.message);
    return NextResponse.json({ error: 'Failed to load analytics' }, { status: 500 });
  }
}
