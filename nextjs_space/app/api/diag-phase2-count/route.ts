/**
 * TEMPORARY read-only diagnostic endpoint — DINK MUSIC Stage 2 (phase2 branch only).
 *
 * Purpose: confirm whether the preview-etapa2 test database contains the editorial
 * content rows, and on which DB host/name the preview is actually running.
 *
 * Safety:
 *  - Read-only: only prisma.count() / SELECT. No writes, no migrations.
 *  - Token-protected (?token=...). Returns 404 without the exact token.
 *  - HARD-DISABLED in production: returns 404 when VERCEL_ENV === 'production'.
 *  - Never exposes credentials: only the DB host and database name (no user/password).
 *
 * MUST be deleted after verification.
 */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

const DIAG_TOKEN = 'countphase2-5b9d2a7f1c3e48a6';

export async function GET(request: Request) {
  // Never allow in production.
  if (process.env.VERCEL_ENV === 'production') {
    return new NextResponse('Not found', { status: 404 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get('token') !== DIAG_TOKEN) {
    return new NextResponse('Not found', { status: 404 });
  }

  // Non-sensitive connection identity (host + db name only, no credentials).
  let dbHost = 'unknown';
  let dbName = 'unknown';
  try {
    const raw = process.env.DATABASE_URL ?? '';
    const u = new URL(raw);
    dbHost = u.hostname;
    dbName = u.pathname.replace(/^\//, '');
  } catch {
    /* ignore parse errors; never expose raw string */
  }

  const counts: Record<string, number | string> = {};
  const errors: Record<string, string> = {};

  // Editorial / content tables relevant to the homepage and section pages.
  const tables: Array<[string, () => Promise<number>]> = [
    ['Article', () => prisma.article.count()],
    ['ArticleTranslation', () => prisma.articleTranslation.count()],
    ['Event', () => prisma.event.count()],
    ['TournamentResult', () => prisma.tournamentResult.count()],
    ['MagazineEdition', () => prisma.magazineEdition.count()],
    ['SponsorBanner', () => prisma.sponsorBanner.count()],
    ['Product', () => prisma.product.count()],
    ['Tip', () => prisma.tip.count()],
    ['Junior', () => prisma.junior.count()],
    ['Country', () => prisma.country.count()],
    ['FooterPartner', () => prisma.footerPartner.count()],
    ['SiteSetting', () => prisma.siteSetting.count()],
    ['User', () => prisma.user.count()],
  ];

  for (const [name, fn] of tables) {
    try {
      counts[name] = await fn();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      counts[name] = 'ERROR';
      errors[name] = msg.slice(0, 300); // surface hidden query errors, truncated
    }
  }

  return NextResponse.json({
    ok: true,
    vercelEnv: process.env.VERCEL_ENV ?? 'local',
    dbHost,
    dbName,
    counts,
    errors,
    hint: 'Read-only diagnostic. Delete after use.',
    checkedAt: new Date().toISOString(),
  });
}
