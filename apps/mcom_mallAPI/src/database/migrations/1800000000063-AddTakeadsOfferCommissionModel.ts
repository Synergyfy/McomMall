import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Persist the monetization model the admin chose for an offer so the tracking
 * link can be pinned to CPA or CPC and re-applied on later resolutions.
 * `auto` keeps TakeAds' previous behaviour of choosing the model itself.
 */
export class AddTakeadsOfferCommissionModel1800000000063 implements MigrationInterface {
  name = 'AddTakeadsOfferCommissionModel1800000000063';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "takeads_offers"
        ADD "commissionModel" character varying(10) NOT NULL DEFAULT 'auto'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" DROP COLUMN "commissionModel"`,
    );
  }
}
