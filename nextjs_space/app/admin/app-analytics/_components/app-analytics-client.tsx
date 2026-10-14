"use client";

import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download, Smartphone, Globe, Monitor } from 'lucide-react';

// ---- Types ----

interface Stats {
  total: number;
  today: number;
  week: number;
  month: number;
}

interface DailyPoint {
  date: string;
  count: number;
}

interface GeoRow {
  location: string;
  count: number;
}

interface PlatformRow {
  platform: string;
  count: number;
}

interface BrowserRow {
  browser: string;
  count: number;
}

interface Props {
  stats: Stats;
  dailySeries: DailyPoint[];
  geoBreakdown: GeoRow[];
  platformBreakdown: PlatformRow[];
  browserBreakdown: BrowserRow[];
}

// ---- KPI Card ----

function KpiCard({ label, value, icon: Icon, color }: {
  label: string;
  value: number;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
      <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${color}`}>
        <Icon size={22} className="text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value.toLocaleString()}</p>
        <p className="text-xs text-gray-500 mt-0.5">{label}</p>
      </div>
    </div>
  );
}

// ---- Breakdown Table ----

function BreakdownTable({ title, rows, keyLabel }: {
  title: string;
  rows: { key: string; count: number }[];
  keyLabel: string;
}) {
  const max = rows[0]?.count ?? 1;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100">
        <h3 className="font-semibold text-gray-800 text-sm">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <p className="text-center text-gray-400 py-8 text-sm">Sin datos aún</p>
      ) : (
        <div className="divide-y divide-gray-50">
          {rows.map((r, i) => (
            <div key={i} className="px-5 py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-700 truncate">{r.key || '—'}</p>
                <div className="mt-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${(r.count / max) * 100}%` }}
                  />
                </div>
              </div>
              <span className="text-sm font-semibold text-gray-800 shrink-0">{r.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Platform label ----

const PLATFORM_LABELS: Record<string, string> = {
  android: '🤖 Android',
  ios: '🍎 iOS',
  windows: '🪟 Windows',
  macos: '🍏 macOS',
  linux: '🐧 Linux',
  unknown: '❓ Desconocido',
};

const BROWSER_LABELS: Record<string, string> = {
  chrome: '🟢 Chrome',
  edge: '🔵 Edge',
  firefox: '🟠 Firefox',
  safari: '🔷 Safari',
  samsung: '📱 Samsung',
  chromium: '⚪ Chromium',
  unknown: '❓ Desconocido',
};

// ---- Main Component ----

export default function AppAnalyticsClient({
  stats,
  dailySeries,
  geoBreakdown,
  platformBreakdown,
  browserBreakdown,
}: Props) {

  const geoRows = geoBreakdown.map(r => ({ key: r.location, count: r.count }));
  const platRows = platformBreakdown.map(r => ({ key: PLATFORM_LABELS[r.platform] ?? r.platform, count: r.count }));
  const brwRows = browserBreakdown.map(r => ({ key: BROWSER_LABELS[r.browser] ?? r.browser, count: r.count }));

  // Shorten x-axis labels: show only last 4 chars (e.g. "10-25")
  const chartData = dailySeries.map(d => ({
    ...d,
    label: d.date.slice(5), // MM-DD
  }));

  return (
    <div className="space-y-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total instalaciones" value={stats.total} icon={Download} color="bg-indigo-500" />
        <KpiCard label="Hoy" value={stats.today} icon={Smartphone} color="bg-emerald-500" />
        <KpiCard label="Esta semana" value={stats.week} icon={Globe} color="bg-amber-500" />
        <KpiCard label="Este mes" value={stats.month} icon={Monitor} color="bg-rose-500" />
      </div>

      {/* Daily Chart */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h3 className="font-semibold text-gray-800 text-sm mb-4">Instalaciones diarias — últimos 30 días</h3>
        {stats.total === 0 ? (
          <p className="text-center text-gray-400 py-12 text-sm">
            Aún no hay instalaciones registradas. El gráfico aparecerá cuando alguien instale la app.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#9ca3af' }}
                tickLine={false}
                axisLine={false}
                interval={4}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#9ca3af' }}
                tickLine={false}
                axisLine={false}
                width={28}
              />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
                formatter={(v: number) => [v, 'Instalaciones']}
                labelFormatter={(l) => `Fecha: ${l}`}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="count"
                name="Instalaciones"
                stroke="#6366f1"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Breakdown Tables */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <BreakdownTable title="🌍 País / Región / Ciudad" rows={geoRows} keyLabel="Ubicación" />
        <BreakdownTable title="📱 Plataforma" rows={platRows} keyLabel="Plataforma" />
        <BreakdownTable title="🌐 Navegador" rows={brwRows} keyLabel="Navegador" />
      </div>

      {/* Note */}
      <p className="text-xs text-gray-400 text-center">
        Nota: el evento <code>appinstalled</code> no se dispara en iOS/Safari — esas instalaciones no se registran aquí.
        Para métricas de sesiones PWA y visitantes, consulta Google Analytics 4.
      </p>
    </div>
  );
}
