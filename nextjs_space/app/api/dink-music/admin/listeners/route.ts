/**
 * DINK MUSIC — admin subscribers list (protected).
 * Lists registered listeners for the admin "Subscribers" view, with optional
 * CSV export. Never returns verification token fields. Phone/email are shown
 * because an authenticated admin manages subscribers (same policy as the
 * existing editorial subscribers endpoint).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { csvResponse } from '@/lib/csv-export';
import { requireMusicAdmin } from '@/lib/dink-music/admin-guard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const guard = await requireMusicAdmin();
  if (!guard.ok) {
    return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  }

  try {
    const { searchParams } = new URL(req.url);
    const format = searchParams.get('format');

    const listeners = await prisma.musicListener.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        countryCode: true,
        dialCode: true,
        phoneE164: true,
        emailVerified: true,
        pushOptIn: true,
        pushOptInAt: true,
        createdAt: true,
        lastSeenAt: true,
        // verifyToken* fields are intentionally NOT selected (never exposed).
      },
    });

    if (format === 'csv') {
      const headers = ['Email', 'Country', 'Dial Code', 'Phone', 'Email Verified', 'Push Opt-In', 'Registered', 'Last Seen'];
      const rows = listeners.map((l) => [
        l.email,
        l.countryCode,
        l.dialCode,
        l.phoneE164,
        l.emailVerified ? 'yes' : 'no',
        l.pushOptIn ? 'yes' : 'no',
        new Date(l.createdAt).toISOString(),
        new Date(l.lastSeenAt).toISOString(),
      ]);
      return csvResponse(headers, rows, 'dink_music_listeners');
    }

    return NextResponse.json({ listeners, total: listeners.length });
  } catch (err: any) {
    console.error('[DinkMusic admin listeners] error:', err?.message);
    return NextResponse.json({ error: 'Failed to load listeners' }, { status: 500 });
  }
}
