import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveTakeadsOfferPrice1800000000064
  implements MigrationInterface
{
  name = 'RemoveTakeadsOfferPrice1800000000064';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" DROP COLUMN IF EXISTS "price"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "takeads_offers" ADD "price" integer`,
    );
  }
}
