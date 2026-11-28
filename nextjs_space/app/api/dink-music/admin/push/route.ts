/**
 * DINK MUSIC — admin push send (protected, segmented).
 * Sends a notification ONLY to DINK MUSIC opted-in devices. Dry-run safe: in
 * preview no real push is sent (the guard simulates the call). Also reports the
 * current opt-in audience size from our own DB for the admin UI.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireMusicAdmin } from '@/lib/dink-music/admin-guard';
import { sendMusicPush } from '@/lib/dink-music/push';

export const dynamic = 'force-dynamic';

// GET — audience size (opt-in listeners) for the push composer.
export async function GET() {
  const guard = await requireMusicAdmin();
  if (!guard.ok) return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  try {
    const optIns = await prisma.musicListener.count({ where: { pushOptIn: true } });
    return NextResponse.json({ optInListeners: optIns });
  } catch (err: any) {
    console.error('[DinkMusic admin push GET] error:', err?.message);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// POST — send a segmented push (dry-run safe).
export async function POST(req: NextRequest) {
  const guard = await requireMusicAdmin();
  if (!guard.ok) return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  try {
    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? '').trim();
    const message = String(body.message ?? '').trim();
    const url = body.url ? String(body.url).trim() : undefined;

    if (!title || !message) {
      return NextResponse.json({ error: 'Title and message are required.' }, { status: 400 });
    }

    const result = await sendMusicPush({ title, message, url });
    return NextResponse.json({
      success: result.ok,
      dryRun: result.dryRun,
      recipients: result.recipients ?? null,
      ...(result.error ? { error: result.error } : {}),
      message: result.dryRun
        ? 'Dry-run: no real notification sent in this environment.'
        : result.ok
          ? 'Notification sent to DINK MUSIC opted-in devices.'
          : 'Notification could not be sent.',
    });
  } catch (err: any) {
    console.error('[DinkMusic admin push POST] error:', err?.message);
    return NextResponse.json({ error: 'Failed to send' }, { status: 500 });
  }
}
