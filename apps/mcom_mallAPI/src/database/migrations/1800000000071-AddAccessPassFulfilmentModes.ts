import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the three fulfilment choices to an access-pass checkout:
 * immediate, after_plan, and code.
 *
 * Existing rows default to `immediate`, which is the behaviour they were
 * created with.
 */
export class AddAccessPassFulfilmentModes1800000000071
  implements MigrationInterface
{
  name = 'AddAccessPassFulfilmentModes1800000000071';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "access_pass_checkouts_fulfilment_mode_enum" AS ENUM ('immediate', 'after_plan', 'code')`,
    );
    await queryRunner.query(
      `ALTER TABLE "access_pass_checkouts"
         ADD COLUMN "fulfilment_mode" "access_pass_checkouts_fulfilment_mode_enum" NOT NULL DEFAULT 'immediate'`,
    );
    await queryRunner.query(
      `ALTER TABLE "access_pass_checkouts" ADD COLUMN "code_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "access_pass_checkouts"
         ADD CONSTRAINT "FK_access_pass_checkouts_code"
         FOREIGN KEY ("code_id") REFERENCES "access_pass_codes"("id")
         ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_checkouts_code" ON "access_pass_checkouts" ("code_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_access_pass_checkouts_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "access_pass_checkouts" DROP CONSTRAINT IF EXISTS "FK_access_pass_checkouts_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "access_pass_checkouts" DROP COLUMN IF EXISTS "code_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "access_pass_checkouts" DROP COLUMN IF EXISTS "fulfilment_mode"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_checkouts_fulfilment_mode_enum"`,
    );
  }
}
