"use client";
import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import {
  Download,
  Share,
  SquarePlus,
  EllipsisVertical,
  Smartphone,
  Monitor,
  X,
  ArrowRight,
  Check,
  Plus,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/language-context';
import type { Locale } from '@/lib/i18n/translations';

/**
 * DOWNLOAD APP — additive, self-contained entry point to the SAME browser PWA
 * install mechanism the site already uses (beforeinstallprompt / Add to Home
 * Screen). It does NOT create a second install system and does NOT modify the
 * existing auto install banner, the player, auth, subscriptions, the DB or the
 * admin panel. It only:
 *   - renders a permanent header button next to DINK MUSIC (web only), and
 *   - opens a visual, localized (EN/ES/PT) install wizard.
 * The button is hidden when DINK Authority already runs as an installed PWA.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Platform = 'ios' | 'android' | 'desktop';

// ---------------------------------------------------------------------------
// Localized copy (kept local so no existing shared file needs changes).
// The button label and the final tagline stay in English on purpose (fixed
// brand copy); the step-by-step instructions adapt to the selected language.
// ---------------------------------------------------------------------------
type Copy = {
  title: string;
  choose: string;
  detected: string;
  tabIphone: string;
  tabAndroid: string;
  tabDesktop: string;
  installNow: string;
  installChecking: string;
  installed: string;
  dismissed: string;
  tapHere: string;
  ios: string[];
  android: string[];
  desktopChromium: string[];
  desktopUnsupported: string;
  close: string;
};

const COPY: Record<Locale, Copy> = {
  en: {
    title: 'Install DINK Authority',
    choose: 'Choose your device',
    detected: 'Detected',
    tabIphone: 'iPhone',
    tabAndroid: 'Android',
    tabDesktop: 'PC / Mac',
    installNow: 'INSTALL APP',
    installChecking: 'Opening installer…',
    installed: 'Installed! Look for the DINK Authority icon.',
    dismissed: 'Installation cancelled. You can try again anytime.',
    tapHere: 'Tap here',
    ios: [
      'Open DINK Authority in Safari.',
      'Tap the Share icon.',
      'Select Add to Home Screen.',
      'Tap Add.',
      'Find the DINK Authority icon on your home screen.',
    ],
    android: [
      'Open DINK Authority in Google Chrome.',
      'Tap INSTALL APP for a direct install when available.',
      'If it does not appear, tap the browser three-dot menu.',
      'Select Install app or Add to Home screen.',
      'Confirm the installation.',
    ],
    desktopChromium: [
      'Open DINK Authority in Google Chrome, Edge or Brave.',
      'Click INSTALL APP, or the install icon in the address bar.',
      'If it does not appear, open the browser menu and choose Install DINK Authority.',
      'Confirm to add the app to your desktop.',
    ],
    desktopUnsupported:
      'Your current browser may not support installing web apps. For the best experience, open DINK Authority in Google Chrome, Microsoft Edge or Brave.',
    close: 'Close',
  },
  es: {
    title: 'Instala DINK Authority',
    choose: 'Elige tu dispositivo',
    detected: 'Detectado',
    tabIphone: 'iPhone',
    tabAndroid: 'Android',
    tabDesktop: 'PC / Mac',
    installNow: 'INSTALL APP',
    installChecking: 'Abriendo el instalador…',
    installed: '¡Instalada! Busca el icono de DINK Authority.',
    dismissed: 'Instalación cancelada. Puedes intentarlo cuando quieras.',
    tapHere: 'Pulsa aquí',
    ios: [
      'Abre DINK Authority en Safari.',
      'Presiona el icono Compartir.',
      'Selecciona Añadir a pantalla de inicio.',
      'Presiona Añadir.',
      'Busca el icono de DINK Authority en tu pantalla de inicio.',
    ],
    android: [
      'Abre DINK Authority en Google Chrome.',
      'Presiona INSTALL APP para iniciar la instalación directa cuando esté disponible.',
      'Si no aparece la opción, presiona los tres puntos del navegador.',
      'Selecciona Instalar aplicación o Añadir a pantalla de inicio.',
      'Confirma la instalación.',
    ],
    desktopChromium: [
      'Abre DINK Authority en Google Chrome, Edge o Brave.',
      'Haz clic en INSTALL APP o en el icono de instalación de la barra de direcciones.',
      'Si no aparece, abre el menú del navegador y elige Instalar DINK Authority.',
      'Confirma para añadir la app a tu escritorio.',
    ],
    desktopUnsupported:
      'Es posible que tu navegador actual no permita instalar aplicaciones web. Para la mejor experiencia, abre DINK Authority en Google Chrome, Microsoft Edge o Brave.',
    close: 'Cerrar',
  },
  pt: {
    title: 'Instale o DINK Authority',
    choose: 'Escolha seu dispositivo',
    detected: 'Detectado',
    tabIphone: 'iPhone',
    tabAndroid: 'Android',
    tabDesktop: 'PC / Mac',
    installNow: 'INSTALL APP',
    installChecking: 'Abrindo o instalador…',
    installed: 'Instalado! Procure o ícone do DINK Authority.',
    dismissed: 'Instalação cancelada. Você pode tentar novamente quando quiser.',
    tapHere: 'Toque aqui',
    ios: [
      'Abra o DINK Authority no Safari.',
      'Toque no ícone Compartilhar.',
      'Selecione Adicionar à Tela de Início.',
      'Toque em Adicionar.',
      'Encontre o ícone do DINK Authority na sua tela de início.',
    ],
    android: [
      'Abra o DINK Authority no Google Chrome.',
      'Toque em INSTALL APP para a instalação direta quando disponível.',
      'Se a opção não aparecer, toque nos três pontos do navegador.',
      'Selecione Instalar aplicativo ou Adicionar à tela de início.',
      'Confirme a instalação.',
    ],
    desktopChromium: [
      'Abra o DINK Authority no Google Chrome, Edge ou Brave.',
      'Clique em INSTALL APP ou no ícone de instalação na barra de endereços.',
      'Se não aparecer, abra o menu do navegador e escolha Instalar DINK Authority.',
      'Confirme para adicionar o app à sua área de trabalho.',
    ],
    desktopUnsupported:
      'Seu navegador atual pode não oferecer suporte à instalação de apps web. Para a melhor experiência, abra o DINK Authority no Google Chrome, Microsoft Edge ou Brave.',
    close: 'Fechar',
  },
};

// Fixed English brand copy (per spec).
const FINAL_LINE_1 = "INSTALL IT IN SECONDS. IT'S FREE!";
const FINAL_LINE_2 = 'Enjoy DINK Authority Magazine and DINK MUSIC 24/7.';

function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
  const iPadOS = navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1;
  if (iOS || iPadOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function isChromiumDesktop(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Chrome|Chromium|Edg|Brave|OPR/i.test(ua) && !/Mobile/i.test(ua);
}

export default function DownloadAppButton() {
  const { locale } = useLanguage();
  const copy = COPY[locale] ?? COPY.en;

  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>('desktop');
  const [tab, setTab] = useState<Platform>('desktop');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installMsg, setInstallMsg] = useState<string | null>(null);
  const [chromium, setChromium] = useState(false);

  useEffect(() => {
    setMounted(true);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;
    setIsStandalone(standalone);

    const p = detectPlatform();
    setPlatform(p);
    setTab(p);
    setChromium(isChromiumDesktop());

    // Own listener — captures the browser install prompt without touching the
    // existing auto banner (which keeps its own copy independently).
    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstallMsg(copy.installed);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lock body scroll and support Escape key while the wizard is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const runNativeInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    setInstallMsg(copy.installChecking);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      setInstallMsg(outcome === 'accepted' ? copy.installed : copy.dismissed);
    } catch {
      setInstallMsg(null);
    }
  }, [deferredPrompt, copy]);

  const openWizard = () => {
    setInstallMsg(null);
    setTab(platform);
    setOpen(true);
  };

  // Hidden before hydration (prevents flash in installed PWA) and whenever running as an installed PWA.
  if (!mounted || isStandalone) return null;

  return (
    <>
      <button
        type="button"
        onClick={openWizard}
        aria-label="Download App Here"
        className="group flex flex-shrink-0 items-center gap-1.5 rounded-full border border-brand-neon/70 bg-brand-purple-dark px-2.5 py-1.5 transition-all hover:bg-brand-neon/15 md:gap-2 md:px-3"
      >
        <Download size={15} className="flex-shrink-0 text-brand-neon transition-transform group-hover:translate-y-[1px] md:h-4 md:w-4" />
        <span className="flex flex-col items-center leading-none whitespace-nowrap">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white sm:text-[11px] md:text-[13px]">
            DOWNLOAD APP
          </span>
          <span className="mt-[2px] text-[8px] font-bold uppercase tracking-wider text-brand-neon md:text-[9px]">
            HERE
          </span>
        </span>
      </button>

      {open && (
        <InstallWizard
          copy={copy}
          tab={tab}
          setTab={setTab}
          platform={platform}
          chromium={chromium}
          canNative={!!deferredPrompt}
          installMsg={installMsg}
          onNativeInstall={runNativeInstall}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Wizard modal
// ---------------------------------------------------------------------------
function InstallWizard(props: {
  copy: Copy;
  tab: Platform;
  setTab: (p: Platform) => void;
  platform: Platform;
  chromium: boolean;
  canNative: boolean;
  installMsg: string | null;
  onNativeInstall: () => void;
  onClose: () => void;
}) {
  const { copy, tab, setTab, platform, chromium, canNative, installMsg, onNativeInstall, onClose } = props;

  const tabs: { id: Platform; label: string; icon: React.ReactNode }[] = [
    { id: 'ios', label: copy.tabIphone, icon: <Smartphone size={16} /> },
    { id: 'android', label: copy.tabAndroid, icon: <Smartphone size={16} /> },
    { id: 'desktop', label: copy.tabDesktop, icon: <Monitor size={16} /> },
  ];

  return (
    <div
      className="fixed inset-0 z-[10050] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-brand-neon/25 bg-brand-purple shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Neon top accent */}
        <div className="h-[3px] w-full bg-brand-neon" />

        {/* Header */}
        <div className="flex items-center gap-3 px-5 pb-3 pt-4">
          <Image src="/icon-192x192.png" alt="DINK Authority" width={40} height={40} className="h-10 w-10 rounded-xl" />
          <h2 className="flex-1 font-heading text-lg font-bold text-white sm:text-xl">{copy.title}</h2>
          <button
            onClick={onClose}
            aria-label={copy.close}
            className="rounded-full p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={22} />
          </button>
        </div>

        {/* Device tabs */}
        <div className="px-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/40">{copy.choose}</p>
          <div className="grid grid-cols-3 gap-2">
            {tabs.map((tDef) => {
              const active = tab === tDef.id;
              return (
                <button
                  key={tDef.id}
                  onClick={() => setTab(tDef.id)}
                  className={`relative flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-bold transition-all ${
                    active
                      ? 'border-brand-neon bg-brand-neon/15 text-white'
                      : 'border-white/10 bg-white/5 text-white/60 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className={active ? 'text-brand-neon' : ''}>{tDef.icon}</span>
                  {tDef.label}
                  {platform === tDef.id && (
                    <span className="absolute -top-2 right-1 rounded-full bg-brand-neon px-1.5 py-[1px] text-[8px] font-bold uppercase text-brand-purple">
                      {copy.detected}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="mt-4 flex-1 overflow-y-auto px-5">
          {tab === 'ios' && <IOSGuide copy={copy} />}
          {tab === 'android' && (
            <AndroidGuide copy={copy} canNative={canNative && platform === 'android'} onNativeInstall={onNativeInstall} />
          )}
          {tab === 'desktop' && (
            <DesktopGuide copy={copy} chromium={chromium} canNative={canNative && platform === 'desktop'} onNativeInstall={onNativeInstall} />
          )}

          {installMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-brand-neon/30 bg-brand-neon/10 px-3 py-2 text-sm font-semibold text-brand-neon">
              <Check size={16} /> {installMsg}
            </div>
          )}
        </div>

        {/* Final message */}
        <div className="mt-4 border-t border-white/10 bg-brand-purple-dark px-5 py-4 text-center">
          <p className="font-heading text-base font-extrabold uppercase tracking-wide text-brand-neon">{FINAL_LINE_1}</p>
          <p className="mt-1 text-sm text-white/70">{FINAL_LINE_2}</p>
          <button
            onClick={onClose}
            className="mt-3 w-full rounded-xl bg-white/10 py-2.5 text-sm font-bold uppercase tracking-wider text-white transition-all hover:bg-white/20"
          >
            {copy.close}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Step list -------------------------------------------------------------
function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-3">
      {items.map((text, i) => (
        <li key={i} className="flex items-start gap-3">
          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-neon text-sm font-extrabold text-brand-purple">
            {i + 1}
          </span>
          <span className="pt-0.5 text-[15px] leading-snug text-white/85">{text}</span>
        </li>
      ))}
    </ol>
  );
}

// --- Phone mock frame ------------------------------------------------------
function PhoneMock({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto mb-4 w-[180px] select-none">
      <div className="rounded-[26px] border-[5px] border-white/15 bg-black p-2 shadow-xl">
        <div className="flex flex-col items-center gap-2 rounded-[18px] bg-gradient-to-b from-brand-purple-light to-brand-purple px-3 py-4">
          {children}
        </div>
      </div>
    </div>
  );
}

function AppIconOnScreen() {
  return (
    <div className="flex flex-col items-center gap-1">
      <Image src="/icon-192x192.png" alt="DINK Authority" width={48} height={48} className="h-12 w-12 rounded-xl shadow-lg" />
      <span className="text-[10px] font-semibold text-white/80">DINK Authority</span>
    </div>
  );
}

function IOSGuide({ copy }: { copy: Copy }) {
  return (
    <div>
      <PhoneMock>
        <AppIconOnScreen />
        {/* Safari bottom bar with highlighted Share */}
        <div className="mt-2 flex w-full items-center justify-around rounded-lg bg-black/50 px-2 py-1.5">
          <span className="text-white/35 text-[10px]">‹</span>
          <span className="text-white/35 text-[10px]">›</span>
          <span className="relative">
            <span className="absolute -inset-1.5 animate-ping rounded-full bg-brand-neon/40" />
            <Share size={18} className="relative text-brand-neon" />
          </span>
          <SquarePlus size={16} className="text-white/35" />
          <span className="text-white/35 text-[12px]">⧉</span>
        </div>
        <div className="flex items-center gap-1 text-[9px] font-bold uppercase text-brand-neon">
          <ArrowRight size={11} className="rotate-90" /> {copy.tapHere}
        </div>
      </PhoneMock>
      <Steps items={copy.ios} />
      {/* Add to Home Screen row illustration */}
      <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
        <span className="text-sm font-semibold text-white/80">Add to Home Screen</span>
        <SquarePlus size={18} className="text-brand-neon" />
      </div>
    </div>
  );
}

function AndroidGuide({
  copy,
  canNative,
  onNativeInstall,
}: {
  copy: Copy;
  canNative: boolean;
  onNativeInstall: () => void;
}) {
  return (
    <div>
      <PhoneMock>
        {/* Chrome top bar with highlighted three-dot menu */}
        <div className="mb-2 flex w-full items-center justify-between rounded-lg bg-black/50 px-2 py-1.5">
          <span className="truncate text-[9px] text-white/50">dinkauthoritymagazine.com</span>
          <span className="relative">
            <span className="absolute -inset-1.5 animate-ping rounded-full bg-brand-neon/40" />
            <EllipsisVertical size={16} className="relative text-brand-neon" />
          </span>
        </div>
        <AppIconOnScreen />
        <div className="flex items-center gap-1 text-[9px] font-bold uppercase text-brand-neon">
          <Plus size={11} /> Install app
        </div>
      </PhoneMock>

      {canNative && (
        <button
          onClick={onNativeInstall}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-neon py-3 text-sm font-extrabold uppercase tracking-wider text-brand-purple transition-all hover:brightness-110"
        >
          <Download size={18} /> {copy.installNow}
        </button>
      )}

      <Steps items={copy.android} />
    </div>
  );
}

function DesktopGuide({
  copy,
  chromium,
  canNative,
  onNativeInstall,
}: {
  copy: Copy;
  chromium: boolean;
  canNative: boolean;
  onNativeInstall: () => void;
}) {
  if (!chromium && !canNative) {
    return (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <Monitor size={40} className="text-white/40" />
        <p className="text-[15px] leading-snug text-white/75">{copy.desktopUnsupported}</p>
      </div>
    );
  }
  return (
    <div>
      {canNative && (
        <button
          onClick={onNativeInstall}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-neon py-3 text-sm font-extrabold uppercase tracking-wider text-brand-purple transition-all hover:brightness-110"
        >
          <Download size={18} /> {copy.installNow}
        </button>
      )}
      {/* Address bar install icon illustration */}
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
        <span className="flex-1 truncate text-sm text-white/50">dinkauthoritymagazine.com</span>
        <span className="relative">
          <span className="absolute -inset-1.5 animate-ping rounded-full bg-brand-neon/40" />
          <Download size={16} className="relative text-brand-neon" />
        </span>
      </div>
      <Steps items={copy.desktopChromium} />
    </div>
  );
}
