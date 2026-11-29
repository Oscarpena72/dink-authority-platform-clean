/**
 * DINK MUSIC Stage 2 — create ONE temporary admin user (PREVIEW ONLY).
 *
 * Why this script exists: to let us validate the 6 admin modules against the
 * `preview-etapa2` database using the EXISTING authentication system
 * (NextAuth Credentials + bcrypt + the `User` model). It does NOT modify
 * NextAuth, auth-options, roles, the schema, or any magazine code. It only
 * inserts/updates a single clearly-temporary admin row.
 *
 * SAFETY:
 *  - Refuses to run unless BOTH the target host is exactly the authorized
 *    preview-etapa2 Neon host AND the database name is exactly `neondb`,
 *    so it can never touch production by accident. Override is intentionally
 *    not provided.
 *  - Upserts exactly ONE user with a clearly-temporary email. No production
 *    users are copied and no existing credentials are modified.
 *  - Generates a strong random password if TEMP_ADMIN_PASSWORD is not provided.
 *
 * USAGE (run locally against the preview DB; nothing is deployed):
 *   DATABASE_URL="<preview-etapa2 pooled connection string>" \
 *   npx tsx scripts/create-temp-admin.ts
 *
 * Optional: TEMP_ADMIN_PASSWORD="<your own password>" to set a known password
 * instead of a generated one.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const TEMP_ADMIN_EMAIL = 'music-admin.temp@dinkauthoritymagazine.com';
const TEMP_ADMIN_NAME = 'DINK MUSIC Temp Admin';
const TEMP_ADMIN_ROLE = 'super_admin';

// Authorized preview-etapa2 target (Neon branch "preview-etapa2").
// Both must match exactly or the script refuses to run.
const REQUIRED_DB_NAME = 'neondb';
const REQUIRED_HOST = 'ep-misty-lake-am4u1wwx-pooler.c-5.us-east-1.aws.neon.tech';

function partsFromUrl(url: string): { host: string | null; db: string | null } {
  try {
    const u = new URL(url);
    const host = u.hostname || null;
    // pathname is "/<dbname>"; strip the leading slash and any query string.
    const db = decodeURIComponent(u.pathname.replace(/^\//, '')) || null;
    return { host, db };
  } catch {
    return { host: null, db: null };
  }
}

function strongPassword(): string {
  // 24 url-safe chars, ample entropy for a temporary admin.
  return crypto.randomBytes(18).toString('base64').replace(/[+/=]/g, '').slice(0, 24);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('ERROR: DATABASE_URL is not set. Pass the preview-etapa2 connection string.');
    process.exit(1);
  }

  const { host, db } = partsFromUrl(url);
  if (host !== REQUIRED_HOST || db !== REQUIRED_DB_NAME) {
    console.error(
      'ERROR: refusing to run. The connection does not match the authorized ' +
        'preview-etapa2 target. No changes were made.\n' +
        `  host: got "${host ?? 'unknown'}", expected "${REQUIRED_HOST}"\n` +
        `  db  : got "${db ?? 'unknown'}", expected "${REQUIRED_DB_NAME}"`
    );
    process.exit(1);
  }

  const password = process.env.TEMP_ADMIN_PASSWORD || strongPassword();
  const hashed = await bcrypt.hash(password, 12);

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.upsert({
      where: { email: TEMP_ADMIN_EMAIL },
      // Reset password + ensure role/active on re-run; never touches other users.
      update: { password: hashed, role: TEMP_ADMIN_ROLE, isActive: true, name: TEMP_ADMIN_NAME },
      create: {
        email: TEMP_ADMIN_EMAIL,
        name: TEMP_ADMIN_NAME,
        password: hashed,
        role: TEMP_ADMIN_ROLE,
        isActive: true,
      },
      select: { id: true, email: true, role: true, isActive: true },
    });

    console.log('\n==== TEMP ADMIN READY (preview-etapa2) ====');
    console.log('email   :', user.email);
    console.log('password:', password);
    console.log('role    :', user.role);
    console.log('active  :', user.isActive);
    console.log('id      :', user.id);
    console.log('===========================================\n');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error('Unexpected error:', e?.message ?? e);
  process.exit(1);
});
