import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Plan/variant audience targeting for standalone MCOM promotions, matching
 * the approach used by TakeAds offers.
 */
export class AddPromotionOfferAudience1800000000081
  implements MigrationInterface
{
  name = 'AddPromotionOfferAudience1800000000081';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promotion_offers" ADD COLUMN IF NOT EXISTS "visibility" character varying(20) NOT NULL DEFAULT 'public'`,
    );
    await queryRunner.query(
      `ALTER TABLE "promotion_offers" ADD COLUMN IF NOT EXISTS "allowedPlanVariantIds" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_visibility" ON "promotion_offers" ("visibility")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_promotion_offers_visibility"`,
    );
    await queryRunner.query(
      `ALTER TABLE "promotion_offers" DROP COLUMN IF EXISTS "allowedPlanVariantIds"`,
    );
    await queryRunner.query(
      `ALTER TABLE "promotion_offers" DROP COLUMN IF EXISTS "visibility"`,
    );
  }
}
