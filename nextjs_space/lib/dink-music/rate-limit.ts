/**
 * DINK MUSIC — lightweight in-memory rate limiter (server-side only).
 *
 * WHY THIS FILE IS INDISPENSABLE (Section 11 / Section 13 justification):
 * Section 13 requires anti-abuse / request limiting on the public listener
 * endpoints (register, verify, me/recover). The platform has no shared rate
 * limiter, and we must NOT modify middleware.ts or the general auth system.
 * This tiny, DINK MUSIC-scoped fixed-window counter protects only the new
 * public DINK MUSIC routes and touches nothing editorial.
 *
 * NOTE: it is per-instance (in-memory). That is sufficient anti-abuse for the
 * preview sandbox and a reasonable first layer in production; a distributed
 * store can be added later if ever required (documented limitation).
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Returns true if the action is ALLOWED, false if the caller is rate-limited.
 * @param key    unique identifier (e.g. `${ip}:register`)
 * @param limit  max allowed hits per window
 * @param windowMs window length in ms
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now > existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) {
    return false;
  }
  existing.count += 1;
  return true;
}

/** Best-effort client IP from standard proxy headers. */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]!.trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

// Occasionally prune expired buckets to bound memory.
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    const entries = Array.from(buckets.entries());
    for (const [k, v] of entries) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }, 10 * 60 * 1000).unref?.();
}
