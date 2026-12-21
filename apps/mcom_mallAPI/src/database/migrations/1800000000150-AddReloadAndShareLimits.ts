import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds per-reload amount caps and sharing recipient limits to instrument
 * templates. Existing reloadable templates receive a sensible default cap and
 * existing shareable templates a default maximum number of share recipients.
 */
export class AddReloadAndShareLimits1800000000150
  implements MigrationInterface
{
  name = 'AddReloadAndShareLimits1800000000150';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" ADD COLUMN IF NOT EXISTS "maxReloadAmount" bigint`,
    );
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" ADD COLUMN IF NOT EXISTS "maxSharers" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" ADD COLUMN IF NOT EXISTS "maxReloadAmount" bigint`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" ADD COLUMN IF NOT EXISTS "maxSharers" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "coupon_products" ADD COLUMN IF NOT EXISTS "maxReloadAmount" bigint`,
    );

    // Backfill legacy enabled templates so every allowed reload/share path has
    // an explicit finite limit. Amounts are stored in pence (50000 = £500).
    await queryRunner.query(
      `UPDATE "gift_card_templates" SET "maxReloadAmount" = 50000 WHERE "allowReloading" = true AND "maxReloadAmount" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "gift_card_templates" SET "maxSharers" = 3 WHERE "allowSharing" = true AND "maxSharers" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "voucher_products" SET "maxReloadAmount" = 50000 WHERE "allowReloading" = true AND "maxReloadAmount" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "voucher_products" SET "maxSharers" = 3 WHERE "allowSharing" = true AND "maxSharers" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "coupon_products" SET "maxReloadAmount" = 50000 WHERE "allowReloading" = true AND "maxReloadAmount" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "coupon_products" DROP COLUMN IF EXISTS "maxReloadAmount"`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" DROP COLUMN IF EXISTS "maxSharers"`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" DROP COLUMN IF EXISTS "maxReloadAmount"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" DROP COLUMN IF EXISTS "maxSharers"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" DROP COLUMN IF EXISTS "maxReloadAmount"`,
    );
  }
}
