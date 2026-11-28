"use client";
import React, { useEffect, useState, useCallback } from 'react';
import {
  Radio, Users, BarChart3, Bell, Globe, Settings as SettingsIcon,
  CheckCircle2, Clock, Download, Loader2, Plus, Power, Send, ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

/**
 * DINK MUSIC — admin module. Six sections (Section 6 of the authorization):
 * Dashboard, Subscribers, Audience Analytics, Push Notifications, Countries,
 * Settings. Reads from the protected /api/dink-music/admin/* endpoints.
 */

type Tab = 'dashboard' | 'subscribers' | 'analytics' | 'push' | 'countries' | 'settings';

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'subscribers', label: 'Subscribers', icon: Users },
  { id: 'analytics', label: 'Audience Analytics', icon: Radio },
  { id: 'push', label: 'Push Notifications', icon: Bell },
  { id: 'countries', label: 'Countries', icon: Globe },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

function fmtDuration(seconds: number): string {
  if (!seconds) return '0m';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

interface Analytics {
  listeners: { total: number; verified: number; unverified: number; pushOptIns: number; new24h: number; new7d: number };
  playback: {
    totalSessions: number; totalSeconds: number; totalHours: number; activeNow: number;
    byCountry: { country: string; sessions: number; seconds: number }[];
    byDevice: { device: string; sessions: number; seconds: number }[];
  };
}

export default function DinkMusicAdminClient() {
  const [tab, setTab] = useState<Tab>('dashboard');

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-purple text-brand-neon">
          <Radio size={22} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-brand-purple">DINK MUSIC</h1>
          <p className="text-sm text-gray-500">THE SOUND OF PICKLEBALL — listener registration & analytics</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-1 border-b border-gray-200">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'border-brand-purple text-brand-purple'
                  : 'border-transparent text-gray-500 hover:text-brand-purple'
              }`}
            >
              <Icon size={16} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'dashboard' && <DashboardTab />}
      {tab === 'subscribers' && <SubscribersTab />}
      {tab === 'analytics' && <AnalyticsTab />}
      {tab === 'push' && <PushTab />}
      {tab === 'countries' && <CountriesTab />}
      {tab === 'settings' && <SettingsTab />}
    </div>
  );
}

/* ─────────────────────────── Dashboard ─────────────────────────── */
function StatCard({ label, value, hint, icon }: { label: string; value: string | number; hint?: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</p>
        {icon}
      </div>
      <p className="mt-2 text-3xl font-bold text-brand-purple">{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

function useAnalytics() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dink-music/admin/analytics', { cache: 'no-store' });
      if (!res.ok) { setError('Could not load analytics.'); return; }
      setData(await res.json());
      setError(null);
    } catch { setError('Network error.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

function DashboardTab() {
  const { data, loading, error } = useAnalytics();
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox text={error ?? 'No data'} />;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Listeners" value={data.listeners.total} hint={`${data.listeners.new7d} new this week`} icon={<Users size={18} className="text-brand-neon-dim" />} />
        <StatCard label="Verified" value={data.listeners.verified} hint={`${data.listeners.unverified} pending`} icon={<CheckCircle2 size={18} className="text-green-500" />} />
        <StatCard label="Listening Time" value={`${data.playback.totalHours}h`} hint={`${data.playback.totalSessions} sessions`} icon={<Clock size={18} className="text-brand-neon-dim" />} />
        <StatCard label="Live Now" value={data.playback.activeNow} hint="active in last 60s" icon={<Radio size={18} className="text-red-500" />} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Push Opt-Ins" value={data.listeners.pushOptIns} icon={<Bell size={18} className="text-brand-neon-dim" />} />
        <StatCard label="New (24h)" value={data.listeners.new24h} icon={<Plus size={18} className="text-brand-neon-dim" />} />
        <StatCard label="New (7d)" value={data.listeners.new7d} icon={<Plus size={18} className="text-brand-neon-dim" />} />
      </div>
    </div>
  );
}

/* ─────────────────────────── Subscribers ─────────────────────────── */
interface Listener {
  id: string; email: string; countryCode: string; dialCode: string; phoneE164: string;
  emailVerified: boolean; pushOptIn: boolean; createdAt: string; lastSeenAt: string;
}
function SubscribersTab() {
  const [list, setList] = useState<Listener[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/dink-music/admin/listeners', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((d) => setList(d.listeners || []))
      .catch(() => setError('Could not load subscribers.'))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <Loading />;
  if (error) return <ErrorBox text={error} />;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">{list.length} registered listener(s)</p>
        <a href="/api/dink-music/admin/listeners?format=csv" className="flex items-center gap-2 rounded-lg bg-brand-purple px-3 py-2 text-sm font-medium text-white hover:bg-brand-purple/90">
          <Download size={15} /> Export CSV
        </a>
      </div>
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-400">
            <tr>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Country</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Verified</th>
              <th className="px-4 py-3">Push</th>
              <th className="px-4 py-3">Registered</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {list.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No listeners yet.</td></tr>
            )}
            {list.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium text-brand-purple">{l.email}</td>
                <td className="px-4 py-3">{l.countryCode}</td>
                <td className="px-4 py-3 text-gray-600">{l.phoneE164}</td>
                <td className="px-4 py-3">{l.emailVerified ? <span className="text-green-600">✓</span> : <span className="text-gray-300">—</span>}</td>
                <td className="px-4 py-3">{l.pushOptIn ? <span className="text-green-600">✓</span> : <span className="text-gray-300">—</span>}</td>
                <td className="px-4 py-3 text-gray-500">{new Date(l.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────── Analytics ─────────────────────────── */
function AnalyticsTab() {
  const { data, loading, error } = useAnalytics();
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox text={error ?? 'No data'} />;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Panel title="By Country">
        {data.playback.byCountry.length === 0 ? <Empty /> : (
          <ul className="space-y-2">
            {data.playback.byCountry.map((c) => (
              <li key={c.country} className="flex items-center justify-between text-sm">
                <span className="font-medium text-brand-purple">{c.country}</span>
                <span className="text-gray-500">{c.sessions} sess · {fmtDuration(c.seconds)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="By Device">
        {data.playback.byDevice.length === 0 ? <Empty /> : (
          <ul className="space-y-2">
            {data.playback.byDevice.map((d) => (
              <li key={d.device} className="flex items-center justify-between text-sm">
                <span className="font-medium capitalize text-brand-purple">{d.device}</span>
                <span className="text-gray-500">{d.sessions} sess · {fmtDuration(d.seconds)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Totals">
        <div className="grid grid-cols-2 gap-4">
          <StatCard label="Total Sessions" value={data.playback.totalSessions} />
          <StatCard label="Total Hours" value={`${data.playback.totalHours}h`} />
        </div>
      </Panel>
      <Panel title="Measurement note">
        <p className="text-xs leading-relaxed text-gray-500">
          Listening time counts only confirmed playback intervals (heartbeats) while audio is
          actually playing. Abrupt disconnects never inflate totals. On mobile, browser timers are
          throttled when a tab is backgrounded, so background listening may be under-counted — audio
          continuity is never affected.
        </p>
      </Panel>
    </div>
  );
}

/* ─────────────────────────── Push ─────────────────────────── */
function PushTab() {
  const [optIns, setOptIns] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/dink-music/admin/push', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => d && setOptIns(d.optInListeners))
      .catch(() => {});
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true); setResult(null);
    try {
      const res = await fetch('/api/dink-music/admin/push', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, message, url: url || undefined }),
      });
      const d = await res.json();
      setResult(d.message || (d.success ? 'Sent.' : d.error || 'Failed.'));
    } catch { setResult('Network error.'); }
    finally { setSending(false); }
  };

  return (
    <div className="max-w-xl">
      <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <ShieldCheck size={16} />
        External sends are disabled in preview (dry-run). Opt-in audience:&nbsp;
        <strong>{optIns ?? '—'}</strong> listener(s).
      </div>
      <form onSubmit={send} className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-400">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand-purple" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-400">Message</label>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={180} rows={3}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand-purple" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-400">Link (optional)</label>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand-purple" />
        </div>
        <button type="submit" disabled={sending}
          className="flex items-center gap-2 rounded-lg bg-brand-purple px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-purple/90 disabled:opacity-60">
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          Send to opted-in listeners
        </button>
        {result && <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">{result}</p>}
      </form>
    </div>
  );
}

/* ─────────────────────────── Countries ─────────────────────────── */
interface Country { id: string; name: string; isoCode: string; dialCode: string; flag: string; isActive: boolean; sortOrder: number }
function CountriesTab() {
  const [list, setList] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', isoCode: '', dialCode: '', flag: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetch('/api/dink-music/admin/countries', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((d) => setList(d.countries || []))
      .catch(() => setError('Could not load countries.'))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (c: Country) => {
    await fetch('/api/dink-music/admin/countries', {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
    });
    load();
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const res = await fetch('/api/dink-music/admin/countries', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...form, isoCode: form.isoCode.toUpperCase() }),
    });
    setBusy(false);
    if (res.ok) { setForm({ name: '', isoCode: '', dialCode: '', flag: '' }); setAdding(false); load(); }
    else { const d = await res.json().catch(() => ({})); alert(d.error || 'Failed to add.'); }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorBox text={error} />;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">{list.filter((c) => c.isActive).length} active of {list.length}</p>
        <button onClick={() => setAdding((v) => !v)} className="flex items-center gap-2 rounded-lg bg-brand-purple px-3 py-2 text-sm font-medium text-white hover:bg-brand-purple/90">
          <Plus size={15} /> Add country
        </button>
      </div>
      {adding && (
        <form onSubmit={add} className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-5">
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          <input placeholder="ISO (US)" value={form.isoCode} onChange={(e) => setForm({ ...form, isoCode: e.target.value })} required maxLength={2} className="rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase" />
          <input placeholder="+1" value={form.dialCode} onChange={(e) => setForm({ ...form, dialCode: e.target.value })} required className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          <input placeholder="🇺🇸" value={form.flag} onChange={(e) => setForm({ ...form, flag: e.target.value })} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="rounded-lg bg-brand-neon-dim px-3 py-2 text-sm font-semibold text-brand-purple disabled:opacity-60">
            {busy ? '…' : 'Save'}
          </button>
        </form>
      )}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-400">
            <tr><th className="px-4 py-3">Flag</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">ISO</th><th className="px-4 py-3">Dial</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {list.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 text-lg">{c.flag}</td>
                <td className="px-4 py-3 font-medium text-brand-purple">{c.name}</td>
                <td className="px-4 py-3">{c.isoCode}</td>
                <td className="px-4 py-3">{c.dialCode}</td>
                <td className="px-4 py-3">
                  {c.isActive ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Active</span>
                    : <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">Inactive</span>}
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => toggle(c)} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-brand-purple">
                    <Power size={14} /> {c.isActive ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────── Settings ─────────────────────────── */
function SettingsTab() {
  return (
    <div className="max-w-2xl space-y-4">
      <Panel title="Registration gate">
        <p className="text-sm text-gray-600">
          The first play requires a registered + email-verified listener. This is controlled by the
          <code className="mx-1 rounded bg-gray-100 px-1.5 py-0.5 text-xs">requireRegistration</code>
          flag in <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">lib/dink-music/config.ts</code>.
          Currently <strong className="text-green-600">ON</strong>.
        </p>
      </Panel>
      <Panel title="External operations (safe-preview)">
        <p className="text-sm text-gray-600">
          Emails and push notifications only fire for real in the production deployment. In preview and
          local environments every external call runs in dry-run mode, so nothing is sent while testing.
        </p>
      </Panel>
      <Panel title="Push consent">
        <p className="text-sm text-gray-600">
          Listeners opt into DINK MUSIC notifications independently at registration (not pre-checked).
          Segmented sends target only opted-in devices.
        </p>
      </Panel>
    </div>
  );
}

/* ─────────────────────────── Shared bits ─────────────────────────── */
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">{title}</h3>
      {children}
    </div>
  );
}
function Loading() {
  return <div className="flex items-center gap-2 py-16 text-gray-400"><Loader2 size={18} className="animate-spin" /> Loading…</div>;
}
function ErrorBox({ text }: { text: string }) {
  return <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{text}</div>;
}
function Empty() {
  return <p className="py-4 text-center text-sm text-gray-400">No data yet.</p>;
}
