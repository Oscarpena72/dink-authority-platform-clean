"use client";
import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Search, Menu, X, Globe, Instagram, Facebook, Youtube, ChevronRight, ChevronDown } from 'lucide-react';
import { useRouter, usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/language-context';
import { LOCALE_LABELS, LOCALE_NAMES, Locale } from '@/lib/i18n/translations';
import type { TranslationKey } from '@/lib/i18n/translations';
import TikTokIcon from '@/components/icons/tiktok-icon';
import DinkMusicButton from '@/components/dink-music/dink-music-button';
import DownloadAppButton from '@/components/pwa/download-app-button';

const NAV_ITEMS: { labelKey: TranslationKey; href: string }[] = [
  { labelKey: 'nav.news', href: '/pickleball/news' },
  { labelKey: 'nav.proPlayers', href: '/pickleball/players/pro-players' },
  { labelKey: 'nav.juniors', href: '/pickleball/players/juniors' },
  { labelKey: 'nav.tips', href: '/pickleball/tips' },
  { labelKey: 'nav.enthusiasts', href: '/pickleball/players/enthusiasts' },
  { labelKey: 'nav.results', href: '/pickleball/news/results' },
  { labelKey: 'nav.events', href: '/pickleball/news/events' },
  { labelKey: 'nav.places', href: '/pickleball/news/places' },
  { labelKey: 'nav.magazine', href: '/pickleball/magazine' },
  { labelKey: 'nav.shop', href: '/pickleball/shop' },
];

const LANGUAGE_LINKS: { name: string; href: string; flag: string; code: Locale }[] = [
  { name: 'English', href: '/', flag: '🇺🇸', code: 'en' },
  { name: 'Español', href: '/es/pickleball', flag: '🇪🇸', code: 'es' },
  { name: 'Português', href: '/pt/pickleball', flag: '🇧🇷', code: 'pt' },
];

const LOCALES: Locale[] = ['en', 'es', 'pt'];

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [langOpen, setLangOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [socialLinks, setSocialLinks] = useState<{ icon: any; href: string; label: string }[]>([]);
  const langRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const { locale, setLocale, t } = useLanguage();

  // Fetch social links from site settings
  useEffect(() => {
    fetch('/api/settings')
      .then(res => res.json())
      .then((settings: Record<string, string>) => {
        setSocialLinks([
          { icon: Instagram, href: settings?.social_instagram ?? '#', label: 'Instagram' },
          { icon: Facebook, href: settings?.social_facebook ?? '#', label: 'Facebook' },
          { icon: TikTokIcon, href: settings?.social_tiktok ?? '#', label: 'TikTok' },
          { icon: Youtube, href: settings?.social_youtube ?? '#', label: 'YouTube' },
        ]);
      })
      .catch(() => {
        setSocialLinks([
          { icon: Instagram, href: '#', label: 'Instagram' },
          { icon: Facebook, href: '#', label: 'Facebook' },
          { icon: TikTokIcon, href: '#', label: 'TikTok' },
          { icon: Youtube, href: '#', label: 'YouTube' },
        ]);
      });
  }, []);

  // Detect country context from URL path (e.g., /colombia/... → colombia)
  const COUNTRY_SLUGS = ['colombia', 'canada', 'mexico'];
  const pathSegments = (pathname || '').split('/').filter(Boolean);
  const currentCountrySlug = pathSegments.length > 0 && COUNTRY_SLUGS.includes(pathSegments[0]) ? pathSegments[0] : null;

  // Detect current language from URL path (e.g., /es/... → es, /pt/... → pt, else en)
  const currentLangCode: Locale = pathSegments[0] === 'es' ? 'es' : pathSegments[0] === 'pt' ? 'pt' : 'en';
  const currentLang = LANGUAGE_LINKS.find((l) => l.code === currentLangCode) ?? LANGUAGE_LINKS[0];

  // Build contextual nav items — Magazine link changes based on country context
  const contextualNavItems = NAV_ITEMS.map((item) => {
    if (item.labelKey === 'nav.magazine' && currentCountrySlug) {
      return { ...item, href: `/${currentCountrySlug}/magazine` };
    }
    return item;
  });

  // Close lang dropdown on outside click (bubble phase)
  useEffect(() => {
    if (!langOpen) return;
    const handler = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    // Use setTimeout to avoid the current click event triggering close immediately
    const id = setTimeout(() => {
      document.addEventListener('click', handler);
    }, 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener('click', handler);
    };
  }, [langOpen]);

  // Close world dropdown on outside click
  useEffect(() => {
    if (!worldOpen) return;
    const handler = (e: MouseEvent) => {
      if (worldRef.current && !worldRef.current.contains(e.target as Node)) setWorldOpen(false);
    };
    const id = setTimeout(() => { document.addEventListener('click', handler); }, 0);
    return () => { clearTimeout(id); document.removeEventListener('click', handler); };
  }, [worldOpen]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery?.trim()) {
      router.push(`/pickleball/news?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      setSearchQuery('');
    }
  };

  return (
    <>
      {/* Top utility bar */}
      <div className="bg-brand-purple text-white relative z-[60]">
        <div className="max-w-[1400px] mx-auto px-4 py-1.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-4">
            {socialLinks.map((s: any) => (
              <a key={s?.label} href={s?.href ?? '#'} target="_blank" rel="noopener noreferrer" aria-label={s?.label ?? 'social'} className="hover:text-brand-neon transition-colors">
                <s.icon size={15} />
              </a>
            ))}
          </div>
          <div className="flex items-center gap-4">
            <Link href="/contact" className="hidden sm:block text-white/70 hover:text-brand-neon transition-colors text-[11px] uppercase tracking-wider font-medium">{t('nav.contact')}</Link>
            <div className="relative" ref={langRef}>
              <button onClick={() => setLangOpen(!langOpen)} className="flex items-center gap-1.5 hover:text-brand-neon transition-colors font-medium" aria-label="Language selector">
                <Globe size={13} />
                <span className="text-[11px] uppercase tracking-wider">{LOCALE_LABELS[locale]}</span>
              </button>
              {langOpen && (
                <div className="absolute right-0 mt-2 w-44 bg-brand-purple-light rounded-lg shadow-2xl z-[9999] border border-white/10 overflow-hidden">
                  {LOCALES.map((loc) => (
                    <button
                      key={loc}
                      onClick={() => { setLocale(loc); setLangOpen(false); }}
                      className={`w-full px-4 py-2.5 text-left text-xs font-semibold transition-colors ${
                        locale === loc
                          ? 'text-brand-neon bg-brand-neon/10'
                          : 'text-white hover:bg-white/5 hover:text-brand-neon'
                      }`}
                    >
                      {locale === loc ? '✓ ' : ''}{LOCALE_NAMES[loc]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main header with logo + nav on ONE row */}
      <header className="sticky top-0 z-50 bg-brand-purple shadow-2xl shadow-black/30">
        {/* Neon accent line at top */}
        <div className="h-[3px] neon-gradient" />
        <div className="max-w-[1400px] mx-auto px-4">
          <div className="flex flex-wrap items-center py-[14px] gap-x-2 gap-y-2 sm:gap-x-4">
            {/* Logo — responsive height, auto width, no background */}
            <Link href="/" className="flex-shrink-0">
              <Image
                src="/images/dink-authority-logo-white.png"
                alt="Dink Authority Magazine"
                width={200}
                height={42}
                className="h-[46px] md:h-[54px] lg:h-[68px] w-auto object-contain drop-shadow-[0_0_15px_rgba(57,255,20,0.15)]"
                priority
              />
            </Link>

            {/* DINK MUSIC + DOWNLOAD APP HERE — immediately right of the logo (desktop + mobile) */}
            <div className="ml-1 sm:ml-3 md:ml-4 flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
              <DinkMusicButton />
              <DownloadAppButton />
            </div>

            {/* Desktop navigation — collapsed into the single MENU button (hidden at all sizes) */}
            <nav className="hidden">
              {contextualNavItems.map((item) => (
                <Link
                  key={item.labelKey}
                  href={item.href}
                  className="relative px-3 xl:px-4 py-2 text-[12px] xl:text-[13px] font-bold text-white/80 hover:text-brand-neon uppercase tracking-wider font-heading transition-all group whitespace-nowrap"
                >
                  {t(item.labelKey)}
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-brand-neon scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
                </Link>
              ))}
              {/* Language dropdown */}
              <div className="relative" ref={worldRef}>
                <button
                  onClick={() => setWorldOpen(!worldOpen)}
                  className="relative px-3 xl:px-4 py-2 text-[12px] xl:text-[13px] font-bold text-white/80 hover:text-brand-neon uppercase tracking-wider font-heading transition-all group flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Globe size={14} />
                  {currentLang.name}
                  <ChevronDown size={12} className={`transition-transform ${worldOpen ? 'rotate-180' : ''}`} />
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-brand-neon scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
                </button>
                {worldOpen && (
                  <div className="absolute right-0 mt-0 w-52 bg-brand-purple-light rounded-lg shadow-2xl z-[9999] border border-white/10 overflow-hidden">
                    {LANGUAGE_LINKS.map((l) => (
                      <Link
                        key={l.code}
                        href={l.href}
                        onClick={() => { setLocale(l.code); setWorldOpen(false); }}
                        className={`flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${l.code === currentLangCode ? 'bg-white/10 text-brand-neon' : 'text-white hover:bg-white/10 hover:text-brand-neon'}`}
                      >
                        <span className="text-lg">{l.flag}</span>
                        {l.name}
                        {l.code === currentLangCode && <span className="ml-auto text-brand-neon">✓</span>}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </nav>

            {/* Right actions: search + single MENU button (all resolutions) */}
            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 ml-auto">
              <button onClick={() => setSearchOpen(!searchOpen)} className="p-2 text-white/80 hover:text-brand-neon transition-colors rounded-lg hover:bg-white/5" aria-label={t('search.button')}>
                <Search size={20} />
              </button>
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-white/25 text-white hover:text-brand-neon hover:border-brand-neon transition-colors font-heading text-xs sm:text-sm font-bold uppercase tracking-wider"
                aria-label={t('nav.menu')}
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X size={20} /> : <Menu size={20} />}
                <span>{t('nav.menu')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search bar */}
        {searchOpen && (
          <div className="bg-brand-purple-dark border-t border-white/10">
            <form onSubmit={handleSearch} className="max-w-[1400px] mx-auto px-4 py-3 flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e: any) => setSearchQuery(e?.target?.value ?? '')}
                placeholder={t('search.placeholder')}
                className="flex-1 px-4 py-2.5 rounded-lg bg-brand-purple-light text-white placeholder-white/40 border border-white/15 focus:border-brand-neon focus:outline-none focus:ring-1 focus:ring-brand-neon/50"
                autoFocus
              />
              <button type="submit" className="px-6 py-2.5 bg-brand-neon text-brand-purple-dark font-bold rounded-lg hover:bg-brand-neon-dim transition-colors">
                {t('search.button')}
              </button>
            </form>
          </div>
        )}

        {/* Collapsed navigation menu (all resolutions) */}
        {mobileOpen && (
          <nav className="bg-brand-purple-dark border-t border-white/10">
            <div className="max-w-[1400px] mx-auto px-4 py-3 flex flex-col gap-0.5 max-h-[calc(100vh-140px)] overflow-y-auto">
              {contextualNavItems.map((item) => (
                <Link
                  key={item.labelKey}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="px-4 py-3 text-white hover:text-brand-neon hover:bg-white/5 rounded-lg transition-all font-heading uppercase text-sm font-bold tracking-wide flex items-center justify-between"
                >
                  {t(item.labelKey)}
                  <ChevronRight size={16} className="text-white/30" />
                </Link>
              ))}
              {/* Newsletter CTA inside the menu */}
              <a
                href="#newsletter"
                onClick={() => setMobileOpen(false)}
                className="mt-1 px-4 py-3 bg-brand-neon text-brand-purple-dark rounded-lg transition-all font-heading uppercase text-sm font-bold tracking-wide flex items-center justify-center hover:bg-brand-neon-dim"
              >
                {t('nav.newsletter')}
              </a>
              {/* Language selector - Menu */}
              <div className="mt-2 pt-2 border-t border-white/10">
                <span className="px-4 py-2 text-[11px] text-white/40 uppercase tracking-widest font-bold block">{t('nav.language')}</span>
                {LANGUAGE_LINKS.map((l) => (
                  <Link
                    key={l.code}
                    href={l.href}
                    onClick={() => { setLocale(l.code); setMobileOpen(false); }}
                    className={`px-4 py-3 rounded-lg transition-all font-heading text-sm font-bold tracking-wide flex items-center gap-3 ${l.code === currentLangCode ? 'text-brand-neon bg-white/5' : 'text-white hover:text-brand-neon hover:bg-white/5'}`}
                  >
                    <span className="text-lg">{l.flag}</span>
                    {l.name}
                    {l.code === currentLangCode
                      ? <span className="ml-auto text-brand-neon">✓</span>
                      : <ChevronRight size={16} className="text-white/30 ml-auto" />}
                  </Link>
                ))}
              </div>
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
