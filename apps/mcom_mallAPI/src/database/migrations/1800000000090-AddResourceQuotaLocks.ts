import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Over-quota resources are never deleted or unpublished. This table records
 * which rows are outside the owner's current entitlement so public queries can
 * exclude them while the owner still sees them with a lock badge.
 */
export class AddResourceQuotaLocks1800000000090 implements MigrationInterface {
  name = 'AddResourceQuotaLocks1800000000090';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "resource_quota_locks" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "userId" uuid NOT NULL,
        "resourceType" character varying(64) NOT NULL,
        "resourceId" uuid NOT NULL,
        "reason" character varying(32) NOT NULL DEFAULT 'over_limit',
        "lockedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_resource_quota_locks" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_resource_quota_locks_resource"
      ON "resource_quota_locks" ("resourceType", "resourceId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_resource_quota_locks_user_type"
      ON "resource_quota_locks" ("userId", "resourceType")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_resource_quota_locks_type"
      ON "resource_quota_locks" ("resourceType")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_resource_quota_locks_type"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_resource_quota_locks_user_type"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_resource_quota_locks_resource"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "resource_quota_locks"`);
  }
}
