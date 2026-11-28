/**
 * is-production-host.ts — client-side production-host detector.
 *
 * Browser integrations that would otherwise contaminate production services
 * (Google Analytics page views, OneSignal device registrations) share the SAME
 * keys/app-id across environments, so the only reliable client-side signal that
 * we are on the real production site is the hostname.
 *
 * Returns true ONLY on the canonical production domain. On Vercel Preview
 * (*.vercel.app) and localhost it returns false, so those integrations stay
 * dormant in the Stage 2 safe-preview sandbox. Production behaviour is
 * unchanged because the production hostname matches.
 */
const PRODUCTION_HOSTS = new Set<string>([
  'dinkauthoritymagazine.com',
  'www.dinkauthoritymagazine.com',
]);

export function isProductionHost(): boolean {
  if (typeof window === 'undefined') return false;
  return PRODUCTION_HOSTS.has(window.location.hostname);
}
