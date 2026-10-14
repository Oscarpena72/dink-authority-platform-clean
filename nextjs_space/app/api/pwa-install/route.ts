import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

// Detect platform from User-Agent string
function detectPlatform(ua: string): string {
  const u = ua.toLowerCase();
  if (u.includes('android')) return 'android';
  if (u.includes('iphone') || u.includes('ipad') || u.includes('ipod')) return 'ios';
  if (u.includes('windows')) return 'windows';
  if (u.includes('mac os x') || u.includes('macintosh')) return 'macos';
  if (u.includes('linux')) return 'linux';
  return 'unknown';
}

// Detect browser from User-Agent string
function detectBrowser(ua: string): string {
  const u = ua.toLowerCase();
  if (u.includes('edg/') || u.includes('edge/')) return 'edge';
  if (u.includes('chrome/') && !u.includes('chromium')) return 'chrome';
  if (u.includes('chromium/')) return 'chromium';
  if (u.includes('firefox/')) return 'firefox';
  if (u.includes('safari/') && !u.includes('chrome')) return 'safari';
  if (u.includes('samsung')) return 'samsung';
  return 'unknown';
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get('user-agent') ?? '';
    const country = req.headers.get('x-vercel-ip-country') ?? null;
    const region = req.headers.get('x-vercel-ip-country-region') ?? null;
    const city = req.headers.get('x-vercel-ip-city') ?? null;

    const platform = detectPlatform(ua);
    const browser = detectBrowser(ua);

    // Simple deduplication: skip if same UA+country installed in last 5 minutes
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const existing = await prisma.pwaInstall.findFirst({
      where: {
        userAgent: ua,
        country,
        createdAt: { gte: fiveMinutesAgo },
      },
    });

    if (existing) {
      return NextResponse.json({ ok: true, duplicate: true }, { status: 200 });
    }

    await prisma.pwaInstall.create({
      data: {
        country,
        region,
        city,
        platform,
        browser,
        userAgent: ua,
      },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error('[pwa-install] Error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
