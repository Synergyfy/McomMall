import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds gifting/sharing controls to instrument templates and stores explicit
 * access grants for gift cards and vouchers.
 */
export class AddInstrumentGiftingSharing1800000000140
  implements MigrationInterface
{
  name = 'AddInstrumentGiftingSharing1800000000140';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" ADD COLUMN IF NOT EXISTS "allowGifting" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" ADD COLUMN IF NOT EXISTS "allowSharing" boolean NOT NULL DEFAULT false`,
    );

    await queryRunner.query(
      `ALTER TABLE "voucher_products" ADD COLUMN IF NOT EXISTS "allowReloading" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" ADD COLUMN IF NOT EXISTS "allowGifting" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" ADD COLUMN IF NOT EXISTS "allowSharing" boolean NOT NULL DEFAULT false`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "gift_card_shares" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "gift_card_id" uuid NOT NULL,
        "email" character varying(320) NOT NULL,
        "user_id" uuid,
        "role" character varying(20) NOT NULL DEFAULT 'shared',
        "status" character varying(20) NOT NULL DEFAULT 'pending',
        "invited_by_id" uuid,
        "accepted_at" TIMESTAMP,
        CONSTRAINT "PK_gift_card_shares" PRIMARY KEY ("id"),
        CONSTRAINT "FK_gift_card_shares_card" FOREIGN KEY ("gift_card_id") REFERENCES "gift_cards"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_gift_card_shares_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gift_card_shares_card_email" ON "gift_card_shares" ("gift_card_id", "email")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gift_card_shares_email" ON "gift_card_shares" ("email")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gift_card_shares_user" ON "gift_card_shares" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "voucher_shares" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "voucher_id" uuid NOT NULL,
        "email" character varying(320) NOT NULL,
        "user_id" uuid,
        "role" character varying(20) NOT NULL DEFAULT 'shared',
        "status" character varying(20) NOT NULL DEFAULT 'pending',
        "invited_by_id" uuid,
        "accepted_at" TIMESTAMP,
        CONSTRAINT "PK_voucher_shares" PRIMARY KEY ("id"),
        CONSTRAINT "FK_voucher_shares_voucher" FOREIGN KEY ("voucher_id") REFERENCES "vouchers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_voucher_shares_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_voucher_shares_voucher_email" ON "voucher_shares" ("voucher_id", "email")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_voucher_shares_email" ON "voucher_shares" ("email")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_voucher_shares_user" ON "voucher_shares" ("user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "voucher_shares"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "gift_card_shares"`);

    await queryRunner.query(
      `ALTER TABLE "voucher_products" DROP COLUMN IF EXISTS "allowSharing"`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" DROP COLUMN IF EXISTS "allowGifting"`,
    );
    await queryRunner.query(
      `ALTER TABLE "voucher_products" DROP COLUMN IF EXISTS "allowReloading"`,
    );

    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" DROP COLUMN IF EXISTS "allowSharing"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gift_card_templates" DROP COLUMN IF EXISTS "allowGifting"`,
    );
  }
}
