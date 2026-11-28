/**
 * DINK MUSIC — admin access guard (server-side only).
 *
 * WHY THIS FILE IS INDISPENSABLE (Section 11 / Section 13 justification):
 * Section 13 requires access controls on the DINK MUSIC admin module. The admin
 * data endpoints must be restricted to admin roles. Rather than scatter the same
 * role check across every route (or touch the general auth system), this tiny
 * helper centralises the check. It REUSES the existing NextAuth session and the
 * existing role model (`lib/roles.ts`) — it introduces no new auth system.
 */
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';

const ADMIN_ROLES = ['super_admin', 'admin'];

export interface AdminGuardResult {
  ok: boolean;
  status: number;
  role: string | null;
}

/** Returns ok=true only for an authenticated admin/super_admin session. */
export async function requireMusicAdmin(): Promise<AdminGuardResult> {
  const session = await getServerSession(authOptions);
  if (!session?.user) return { ok: false, status: 401, role: null };
  const role = (session.user as any)?.role ?? null;
  if (!role || !ADMIN_ROLES.includes(role)) {
    return { ok: false, status: 403, role };
  }
  return { ok: true, status: 200, role };
}
