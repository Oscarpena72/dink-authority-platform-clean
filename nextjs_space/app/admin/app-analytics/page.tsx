import { Metadata } from 'next';
import { prisma } from '@/lib/db';
import AppAnalyticsClient from './_components/app-analytics-client';

export const metadata: Metadata = { title: 'App Analytics | Dink Authority Admin' };

// --- Helpers ---

function startOf(unit: 'day' | 'week' | 'month', now: Date): Date {
  const d = new Date(now);
  if (unit === 'day') {
    d.setHours(0, 0, 0, 0);
  } else if (unit === 'week') {
    d.setDate(d.getDate() - d.getDay()); // Sunday
    d.setHours(0, 0, 0, 0);
  } else {
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
  }
  return d;
}

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

// Build a daily time series for the last N days
function buildDailyBuckets(installs: { createdAt: Date }[], days: number) {
  const map: Record<string, number> = {};
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    map[formatDateKey(d)] = 0;
  }
  for (const r of installs) {
    const k = formatDateKey(r.createdAt);
    if (k in map) map[k] = (map[k] ?? 0) + 1;
  }
  return Object.entries(map).map(([date, count]) => ({ date, count }));
}

// --- Page ---

export default async function AppAnalyticsPage() {
  const now = new Date();
  const startDay = startOf('day', now);
  const startWeek = startOf('week', now);
  const startMonth = startOf('month', now);
  const start30 = new Date(now);
  start30.setDate(start30.getDate() - 29);
  start30.setHours(0, 0, 0, 0);

  const [totalInstalls, todayInstalls, weekInstalls, monthInstalls, last30Raw] = await Promise.all([
    prisma.pwaInstall.count(),
    prisma.pwaInstall.count({ where: { createdAt: { gte: startDay } } }),
    prisma.pwaInstall.count({ where: { createdAt: { gte: startWeek } } }),
    prisma.pwaInstall.count({ where: { createdAt: { gte: startMonth } } }),
    prisma.pwaInstall.findMany({
      where: { createdAt: { gte: start30 } },
      select: { createdAt: true, country: true, region: true, city: true, platform: true, browser: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  // Daily chart data (last 30 days)
  const dailySeries = buildDailyBuckets(last30Raw, 30);

  // Geo breakdown
  const geoMap: Record<string, number> = {};
  for (const r of last30Raw) {
    const key = [r.country ?? '—', r.region ?? '—', r.city ?? '—'].join(' / ');
    geoMap[key] = (geoMap[key] ?? 0) + 1;
  }
  const geoBreakdown = Object.entries(geoMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([location, count]) => ({ location, count }));

  // Platform breakdown
  const platMap: Record<string, number> = {};
  for (const r of last30Raw) {
    const k = r.platform ?? 'unknown';
    platMap[k] = (platMap[k] ?? 0) + 1;
  }
  const platformBreakdown = Object.entries(platMap)
    .sort((a, b) => b[1] - a[1])
    .map(([platform, count]) => ({ platform, count }));

  // Browser breakdown
  const brwMap: Record<string, number> = {};
  for (const r of last30Raw) {
    const k = r.browser ?? 'unknown';
    brwMap[k] = (brwMap[k] ?? 0) + 1;
  }
  const browserBreakdown = Object.entries(brwMap)
    .sort((a, b) => b[1] - a[1])
    .map(([browser, count]) => ({ browser, count }));

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-heading font-bold text-gray-900">App Analytics</h1>
        <p className="text-sm text-gray-500 mt-1">
          Instalaciones de la PWA registradas en la base de datos (últimos 30 días en gráficas y tablas).
          Para métricas de sesiones, dispositivos y visitantes consulta GA4.
        </p>
      </div>

      <AppAnalyticsClient
        stats={{ total: totalInstalls, today: todayInstalls, week: weekInstalls, month: monthInstalls }}
        dailySeries={dailySeries}
        geoBreakdown={geoBreakdown}
        platformBreakdown={platformBreakdown}
        browserBreakdown={browserBreakdown}
      />
    </div>
  );
}
