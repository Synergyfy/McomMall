import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTakeadsOfferPromotionMethod1800000000065
  implements MigrationInterface
{
  name = 'AddTakeadsOfferPromotionMethod1800000000065';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" ADD "promotionMethod" character varying(30)`,
    );
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" ADD "lastLinkValidatedAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" DROP COLUMN IF EXISTS "lastLinkValidatedAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" DROP COLUMN IF EXISTS "promotionMethod"`,
    );
  }
}
