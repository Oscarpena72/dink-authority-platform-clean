/**
 * DINK MUSIC — public countries endpoint.
 * GET: list the ACTIVE music countries for the registration dropdown.
 *
 * Idempotent seed: if the MusicCountry table is empty, seed the three initially
 * enabled countries (US, CA, MX). US and CA are independent rows (both dial +1).
 * This never touches the editorial `Country` table.
 */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

const SEED = [
  { name: 'United States', isoCode: 'US', dialCode: '+1', flag: '🇺🇸', sortOrder: 1 },
  { name: 'Canada', isoCode: 'CA', dialCode: '+1', flag: '🇨🇦', sortOrder: 2 },
  { name: 'Mexico', isoCode: 'MX', dialCode: '+52', flag: '🇲🇽', sortOrder: 3 },
];

async function ensureSeed() {
  const count = await prisma.musicCountry.count();
  if (count === 0) {
    // createMany with skipDuplicates is idempotent even on concurrent requests.
    await prisma.musicCountry.createMany({ data: SEED, skipDuplicates: true });
  }
}

export async function GET() {
  try {
    await ensureSeed();
    const countries = await prisma.musicCountry.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { name: true, isoCode: true, dialCode: true, flag: true },
    });
    return NextResponse.json({ countries });
  } catch (err: any) {
    console.error('[DinkMusic countries GET] error:', err?.message);
    return NextResponse.json({ error: 'Failed to load countries' }, { status: 500 });
  }
}
