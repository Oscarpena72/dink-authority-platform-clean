/**
 * DINK MUSIC — admin countries CRUD (protected).
 * Manages the MusicCountry table (separate from the editorial Country model).
 * GET   : list all (including inactive) for the admin Countries view.
 * POST  : add a new music country.
 * PATCH : update an existing one (name/dialCode/flag/isActive/sortOrder).
 * No DELETE: countries are deactivated (isActive=false) rather than removed, so
 * existing listeners' countryCode references always remain valid.
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireMusicAdmin } from '@/lib/dink-music/admin-guard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = await requireMusicAdmin();
  if (!guard.ok) return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  try {
    const countries = await prisma.musicCountry.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return NextResponse.json({ countries });
  } catch (err: any) {
    console.error('[DinkMusic admin countries GET] error:', err?.message);
    return NextResponse.json({ error: 'Failed to load countries' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireMusicAdmin();
  if (!guard.ok) return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name ?? '').trim();
    const isoCode = String(body.isoCode ?? '').trim().toUpperCase();
    const dialCode = String(body.dialCode ?? '').trim();
    const flag = String(body.flag ?? '').trim();
    const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    const isActive = body.isActive !== false;

    if (!name || !/^[A-Z]{2}$/.test(isoCode) || !/^\+\d{1,4}$/.test(dialCode)) {
      return NextResponse.json({ error: 'Provide a valid name, 2-letter ISO code and dial code (e.g. +1).' }, { status: 400 });
    }
    const exists = await prisma.musicCountry.findUnique({ where: { isoCode } });
    if (exists) {
      return NextResponse.json({ error: 'That ISO code already exists.' }, { status: 409 });
    }
    const country = await prisma.musicCountry.create({
      data: { name, isoCode, dialCode, flag, sortOrder, isActive },
    });
    return NextResponse.json({ country });
  } catch (err: any) {
    console.error('[DinkMusic admin countries POST] error:', err?.message);
    return NextResponse.json({ error: 'Failed to create country' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const guard = await requireMusicAdmin();
  if (!guard.ok) return NextResponse.json({ error: 'Forbidden' }, { status: guard.status });
  try {
    const body = await req.json().catch(() => ({}));
    const id = String(body.id ?? '').trim();
    if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });

    const data: Record<string, unknown> = {};
    if (typeof body.name === 'string') data.name = body.name.trim();
    if (typeof body.dialCode === 'string' && /^\+\d{1,4}$/.test(body.dialCode.trim())) data.dialCode = body.dialCode.trim();
    if (typeof body.flag === 'string') data.flag = body.flag.trim();
    if (typeof body.isActive === 'boolean') data.isActive = body.isActive;
    if (Number.isFinite(Number(body.sortOrder))) data.sortOrder = Number(body.sortOrder);

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
    }
    const country = await prisma.musicCountry.update({ where: { id }, data });
    return NextResponse.json({ country });
  } catch (err: any) {
    console.error('[DinkMusic admin countries PATCH] error:', err?.message);
    return NextResponse.json({ error: 'Failed to update country' }, { status: 500 });
  }
}
