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
  Check,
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
  exampleLabel: string;
  iosCaption: string;
  androidCaption: string;
  desktopCaption: string;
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
    exampleLabel: 'Example image — for reference only',
    iosCaption: 'This is how the Share icon looks at the bottom of Safari.',
    androidCaption: 'This is how the three-dot menu looks at the top of Chrome.',
    desktopCaption: 'This is how the install icon looks in the address bar.',
    ios: [
      'Make sure you opened this page in Safari (the blue compass icon). Other browsers on iPhone cannot install the app.',
      'Tap the Share icon — a square with an arrow pointing up — located in the bottom bar of Safari.',
      'In the menu that opens, scroll down and tap "Add to Home Screen".',
      'Tap "Add" in the top-right corner to confirm.',
      'Done! The DINK Authority icon will appear on your home screen, just like any other app. Open it from there.',
    ],
    android: [
      'When the green INSTALL APP button appears above, simply tap it — this starts the installation right away.',
      'In the small window that opens, tap "Install" to confirm.',
      'If the green button does not appear, open this page in Google Chrome and tap the three-dot menu (⋮) at the top right.',
      'In that menu, tap "Install app" (it may also say "Add to Home screen").',
      'Done! The DINK Authority icon will appear on your home screen. Open it from there.',
    ],
    desktopChromium: [
      'When the green INSTALL APP button appears above, click it — this starts the installation right away.',
      'In the small window that opens, click "Install" to confirm.',
      'If the green button does not appear, look at the right end of the address bar for a small install icon and click it.',
      'Still nothing? Open the browser menu (three dots at the top right) and choose "Install DINK Authority".',
      'Done! The app opens in its own window and is added to your computer. You can also pin it to your taskbar or dock.',
    ],
    desktopUnsupported:
      'Your current browser may not support installing web apps. For the best experience, open DINK Authority in Google Chrome, Microsoft Edge or Brave, then reopen this window.',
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
    exampleLabel: 'Imagen de ejemplo — solo de referencia',
    iosCaption: 'Así se ve el icono Compartir en la parte inferior de Safari.',
    androidCaption: 'Así se ve el menú de tres puntos en la parte superior de Chrome.',
    desktopCaption: 'Así se ve el icono de instalación en la barra de direcciones.',
    ios: [
      'Asegúrate de haber abierto esta página en Safari (el icono de la brújula azul). Otros navegadores del iPhone no pueden instalar la app.',
      'Presiona el icono Compartir —un cuadrado con una flecha hacia arriba— que está en la barra inferior de Safari.',
      'En el menú que aparece, desliza hacia abajo y presiona «Añadir a pantalla de inicio».',
      'Presiona «Añadir» en la esquina superior derecha para confirmar.',
      '¡Listo! El icono de DINK Authority aparecerá en tu pantalla de inicio, como cualquier otra app. Ábrela desde ahí.',
    ],
    android: [
      'Cuando aparezca arriba el botón verde INSTALL APP, solo presiónalo: la instalación comienza de inmediato.',
      'En la pequeña ventana que se abre, presiona «Instalar» para confirmar.',
      'Si el botón verde no aparece, abre esta página en Google Chrome y presiona el menú de tres puntos (⋮) en la esquina superior derecha.',
      'En ese menú, presiona «Instalar aplicación» (también puede decir «Añadir a pantalla de inicio»).',
      '¡Listo! El icono de DINK Authority aparecerá en tu pantalla de inicio. Ábrela desde ahí.',
    ],
    desktopChromium: [
      'Cuando aparezca arriba el botón verde INSTALL APP, haz clic en él: la instalación comienza de inmediato.',
      'En la pequeña ventana que se abre, haz clic en «Instalar» para confirmar.',
      'Si el botón verde no aparece, mira en el extremo derecho de la barra de direcciones: busca un pequeño icono de instalación y haz clic en él.',
      '¿Aún nada? Abre el menú del navegador (tres puntos en la esquina superior derecha) y elige «Instalar DINK Authority».',
      '¡Listo! La app se abre en su propia ventana y queda añadida a tu computadora. También puedes anclarla a la barra de tareas o al dock.',
    ],
    desktopUnsupported:
      'Es posible que tu navegador actual no permita instalar aplicaciones web. Para la mejor experiencia, abre DINK Authority en Google Chrome, Microsoft Edge o Brave y vuelve a abrir esta ventana.',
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
    exampleLabel: 'Imagem de exemplo — apenas para referência',
    iosCaption: 'É assim que o ícone Compartilhar aparece na parte inferior do Safari.',
    androidCaption: 'É assim que o menu de três pontos aparece na parte superior do Chrome.',
    desktopCaption: 'É assim que o ícone de instalação aparece na barra de endereços.',
    ios: [
      'Confirme que você abriu esta página no Safari (o ícone da bússola azul). Outros navegadores do iPhone não conseguem instalar o app.',
      'Toque no ícone Compartilhar —um quadrado com uma seta para cima— na barra inferior do Safari.',
      'No menu que aparece, deslize para baixo e toque em «Adicionar à Tela de Início».',
      'Toque em «Adicionar» no canto superior direito para confirmar.',
      'Pronto! O ícone do DINK Authority aparecerá na sua tela de início, como qualquer outro app. Abra por ali.',
    ],
    android: [
      'Quando o botão verde INSTALL APP aparecer acima, basta tocá-lo: a instalação começa na hora.',
      'Na pequena janela que abre, toque em «Instalar» para confirmar.',
      'Se o botão verde não aparecer, abra esta página no Google Chrome e toque no menu de três pontos (⋮) no canto superior direito.',
      'Nesse menu, toque em «Instalar aplicativo» (também pode dizer «Adicionar à tela de início»).',
      'Pronto! O ícone do DINK Authority aparecerá na sua tela de início. Abra por ali.',
    ],
    desktopChromium: [
      'Quando o botão verde INSTALL APP aparecer acima, clique nele: a instalação começa na hora.',
      'Na pequena janela que abre, clique em «Instalar» para confirmar.',
      'Se o botão verde não aparecer, olhe no canto direito da barra de endereços: procure um pequeno ícone de instalação e clique nele.',
      'Ainda nada? Abra o menu do navegador (três pontos no canto superior direito) e escolha «Instalar DINK Authority».',
      'Pronto! O app abre em sua própria janela e fica adicionado ao seu computador. Você também pode fixá-lo na barra de tarefas ou no dock.',
    ],
    desktopUnsupported:
      'Seu navegador atual pode não oferecer suporte à instalação de apps web. Para a melhor experiência, abra o DINK Authority no Google Chrome, Microsoft Edge ou Brave e reabra esta janela.',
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
          <span className="pt-0.5 text-[15px] leading-snug text-white/90">{text}</span>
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

// --- Illustration frame ----------------------------------------------------
// Wraps every mock so it reads clearly as a reference image, NOT something the
// user can tap inside the wizard. Shows an "example / reference only" badge and
// a short caption describing what the picture represents.
function IllustrationFrame({
  label,
  caption,
  children,
}: {
  label: string;
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="mb-4 rounded-2xl border border-dashed border-white/20 bg-white/5 p-3">
      <figcaption className="mb-2 text-center text-[10px] font-bold uppercase tracking-wider text-white/40">
        {label}
      </figcaption>
      <div aria-hidden="true" className="pointer-events-none select-none">
        {children}
      </div>
      <p className="mt-2 text-center text-xs leading-snug text-white/60">{caption}</p>
    </figure>
  );
}

function IOSGuide({ copy }: { copy: Copy }) {
  return (
    <div>
      <IllustrationFrame label={copy.exampleLabel} caption={copy.iosCaption}>
        <PhoneMock>
          <AppIconOnScreen />
          {/* Safari bottom bar with the Share icon marked (static, non-interactive) */}
          <div className="mt-2 flex w-full items-center justify-around rounded-lg bg-black/50 px-2 py-1.5">
            <span className="text-white/35 text-[10px]">‹</span>
            <span className="text-white/35 text-[10px]">›</span>
            <span className="rounded-full ring-2 ring-brand-neon/70 p-0.5">
              <Share size={18} className="text-brand-neon" />
            </span>
            <SquarePlus size={16} className="text-white/35" />
            <span className="text-white/35 text-[12px]">⧉</span>
          </div>
        </PhoneMock>
      </IllustrationFrame>
      <Steps items={copy.ios} />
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
      {canNative && (
        <button
          onClick={onNativeInstall}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-neon py-3 text-sm font-extrabold uppercase tracking-wider text-brand-purple transition-all hover:brightness-110"
        >
          <Download size={18} /> {copy.installNow}
        </button>
      )}

      <IllustrationFrame label={copy.exampleLabel} caption={copy.androidCaption}>
        <PhoneMock>
          {/* Chrome top bar with the three-dot menu marked (static, non-interactive) */}
          <div className="mb-2 flex w-full items-center justify-between rounded-lg bg-black/50 px-2 py-1.5">
            <span className="truncate text-[9px] text-white/50">dinkauthoritymagazine.com</span>
            <span className="rounded-full ring-2 ring-brand-neon/70 p-0.5">
              <EllipsisVertical size={16} className="text-brand-neon" />
            </span>
          </div>
          <AppIconOnScreen />
        </PhoneMock>
      </IllustrationFrame>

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
      <IllustrationFrame label={copy.exampleLabel} caption={copy.desktopCaption}>
        {/* Address bar with the install icon marked (static, non-interactive) */}
        <div className="flex items-center gap-2 rounded-lg bg-black/40 px-3 py-2.5">
          <span className="flex-1 truncate text-sm text-white/50">dinkauthoritymagazine.com</span>
          <span className="rounded-full ring-2 ring-brand-neon/70 p-0.5">
            <Download size={16} className="text-brand-neon" />
          </span>
        </div>
      </IllustrationFrame>
      <Steps items={copy.desktopChromium} />
    </div>
  );
}
