/**
 * TEMPORARY read-only diagnostic endpoint — DINK MUSIC Stage 2.
 *
 * Confirms that the effective database connection in this deployment points to
 * the Neon test branch (preview-etapa2) and NOT to production, WITHOUT exposing
 * any credential. It returns only the database HOST (user/password stripped),
 * the Vercel environment, and a read-only reachability check.
 *
 * SAFETY:
 *  - Hard-refuses to run when VERCEL_ENV === 'production'.
 *  - Requires a secret token (?token=...) that matches DIAG_TOKEN.
 *  - Performs only read-only queries (SELECT current_database(), version()).
 *  - Never prints user, password or the full connection string.
 *
 * THIS FILE IS TEMPORARY AND MUST BE DELETED once verification is complete.
 */
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

const DIAG_TOKEN = 'diagphase2-8fcb314e64ceced5';

function hostFromDatabaseUrl(raw: string | undefined): string {
  if (!raw) return '(DATABASE_URL not set)';
  try {
    // Strip protocol then everything before '@' (credentials), keep host[:port].
    const afterProto = raw.replace(/^[a-zA-Z]+:\/\//, '');
    const afterAt = afterProto.includes('@') ? afterProto.split('@')[1] : afterProto;
    const host = afterAt.split('/')[0].split('?')[0];
    return host;
  } catch {
    return '(unparseable)';
  }
}

export async function GET(request: NextRequest) {
  // Never allow this diagnostic to run in the production deployment.
  if (process.env.VERCEL_ENV === 'production') {
    return NextResponse.json({ error: 'Not available in production.' }, { status: 404 });
  }

  const token = request.nextUrl.searchParams.get('token');
  if (token !== DIAG_TOKEN) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const dbHost = hostFromDatabaseUrl(process.env.DATABASE_URL);

  let currentDatabase: string | null = null;
  let serverVersion: string | null = null;
  let reachable = false;
  try {
    const rows = (await prisma.$queryRawUnsafe(
      'SELECT current_database() AS db, version() AS version',
    )) as Array<{ db: string; version: string }>;
    currentDatabase = rows?.[0]?.db ?? null;
    serverVersion = rows?.[0]?.version ?? null;
    reachable = true;
  } catch (err: any) {
    reachable = false;
    serverVersion = `query failed: ${err?.message ?? 'unknown error'}`;
  }

  return NextResponse.json({
    ok: true,
    note: 'Read-only diagnostic. No credentials are exposed. Delete after verification.',
    vercelEnv: process.env.VERCEL_ENV ?? '(local)',
    dbHost, // host only — user & password stripped
    currentDatabase,
    reachable,
    serverVersion,
  });
}
