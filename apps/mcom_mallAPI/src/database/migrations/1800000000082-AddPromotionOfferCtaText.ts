import { MigrationInterface, QueryRunner } from 'typeorm';

/** Customer-facing call-to-action label for the external purchase link. */
export class AddPromotionOfferCtaText1800000000082
  implements MigrationInterface
{
  name = 'AddPromotionOfferCtaText1800000000082';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promotion_offers" ADD COLUMN IF NOT EXISTS "ctaText" character varying(60)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promotion_offers" DROP COLUMN IF EXISTS "ctaText"`,
    );
  }
}
