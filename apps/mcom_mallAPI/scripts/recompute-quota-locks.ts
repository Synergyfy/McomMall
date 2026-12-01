import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { CapabilityService } from '../src/resources/capability/capability.service';

/**
 * One-off backfill for resource_quota_locks.
 *
 * Run after deploying the quota/lock migration and before relying on public
 * hiding for existing businesses. It is idempotent and can be re-run safely.
 *
 *   pnpm --filter @mcommall/api quota:recompute
 */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const dataSource = app.get(DataSource);
    const capability = app.get(CapabilityService);

    const rows: Array<{ userId: string }> = await dataSource.query(`
      SELECT DISTINCT "userId" FROM "memberships" WHERE "isActive" = true
      UNION
      SELECT DISTINCT "user_id" AS "userId" FROM "access_pass_grants"
       WHERE "status" = 'active' AND "expires_at" > now()
      UNION
      SELECT DISTINCT "user_id" AS "userId" FROM "mcom_central_membership_grants"
       WHERE "isActive" = true
    `);

    const userIds = rows.map((row) => row.userId).filter(Boolean);
    console.log(`Recomputing quota locks for ${userIds.length} user(s)…`);

    for (let index = 0; index < userIds.length; index += 1) {
      await capability.recomputeQuotaLocks(userIds[index]);
      console.log(
        `  ${index + 1}/${userIds.length} ${userIds[index]} complete`,
      );
    }

    console.log('Quota lock backfill complete.');
  } finally {
    // Some modules (mailer, Redis, Redis-backed caches) keep handles open.
    // Close the context but do not let a stuck socket hold the CLI forever.
    await Promise.race([
      app.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ]);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Quota lock backfill failed:', error);
    process.exit(1);
  });
