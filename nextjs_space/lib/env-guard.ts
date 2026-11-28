/**
 * env-guard.ts — DINK MUSIC Stage 2 safe-preview environment guard.
 *
 * PURPOSE
 * Side-effecting calls to external services (email, SMS, push notifications,
 * object-storage writes, analytics) must run for real ONLY in the real Vercel
 * production deployment. In every other environment (Vercel Preview, local dev)
 * they run in "dry-run" mode: the call is intercepted, logged, and a simulated
 * result is returned so flows can be exercised without touching any production
 * service. External operations are therefore BLOCKED BY DEFAULT in the test
 * environment, exactly as required for the Stage 2 preview sandbox.
 *
 * ZERO IMPACT ON PRODUCTION
 * In the production deployment `process.env.VERCEL_ENV === 'production'`, so
 * EXTERNAL_OPS_ENABLED is true and every integration behaves EXACTLY as before.
 * Nothing in production changes.
 *
 * ESCAPE HATCH
 * `DINK_ALLOW_EXTERNAL_OPS=true` can force-enable real calls in a non-production
 * environment if ever needed. It is intentionally OFF by default and must never
 * be set on the preview sandbox.
 */

/** Raw Vercel environment: 'production' | 'preview' | 'development' | '' (local). */
export const VERCEL_ENV = process.env.VERCEL_ENV ?? '';

/** True only in the real production deployment (or when explicitly overridden). */
export const EXTERNAL_OPS_ENABLED =
  process.env.VERCEL_ENV === 'production' ||
  process.env.DINK_ALLOW_EXTERNAL_OPS === 'true';

/** True whenever external side effects must be simulated instead of executed. */
export const DRY_RUN = !EXTERNAL_OPS_ENABLED;

/**
 * Log a blocked external operation in a consistent, greppable format.
 * Never logs credentials — only the service name, action and non-sensitive meta.
 */
export function dryRunLog(
  service: string,
  action: string,
  details?: Record<string, unknown>,
): void {
  // eslint-disable-next-line no-console
  console.warn(
    `[DRY-RUN][${service}] blocked external op "${action}" (env=${VERCEL_ENV || 'local'})` +
      (details ? ` ${JSON.stringify(details)}` : ''),
  );
}

/**
 * Standard simulated result returned to callers when an external op is blocked.
 * Shaped so existing callers treat it as a benign, successful no-op.
 */
export function simulatedResult(service: string, action: string) {
  return { ok: true, dryRun: true, simulated: true, service, action } as const;
}
