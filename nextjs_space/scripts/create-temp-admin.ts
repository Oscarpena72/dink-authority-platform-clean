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
 *  - Refuses to run unless the target database name is exactly `preview-etapa2`,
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
const REQUIRED_DB_NAME = 'preview-etapa2';

function dbNameFromUrl(url: string): string | null {
  try {
    // pathname is "/<dbname>"; strip the leading slash and any query string.
    const path = new URL(url).pathname.replace(/^\//, '');
    return decodeURIComponent(path) || null;
  } catch {
    return null;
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

  const dbName = dbNameFromUrl(url);
  if (dbName !== REQUIRED_DB_NAME) {
    console.error(
      `ERROR: refusing to run. Target database is "${dbName ?? 'unknown'}" but this script ` +
        `only runs against "${REQUIRED_DB_NAME}". No changes were made.`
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
