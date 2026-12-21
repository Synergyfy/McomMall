import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds:
 *  - durable email_queue for background / scheduled Resend delivery
 *  - per-user OTP + last-verified state for masked instrument code reveal
 *  - spentBy / business audit columns on gift card and voucher transactions
 */
export class AddEmailQueueAndInstrumentSecurity1800000000160
  implements MigrationInterface
{
  name = 'AddEmailQueueAndInstrumentSecurity1800000000160';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "email_queue" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "type" character varying(50) NOT NULL,
        "recipient_email" character varying(320) NOT NULL,
        "dedupe_key" character varying,
        "payload" jsonb NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "attempts" integer NOT NULL DEFAULT 0,
        "max_attempts" integer NOT NULL DEFAULT 5,
        "next_attempt_at" timestamptz NOT NULL DEFAULT now(),
        "sent_at" timestamptz,
        "last_error" text,
        CONSTRAINT "PK_email_queue" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_email_queue_dedupe" ON "email_queue" ("dedupe_key")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_email_queue_status_next" ON "email_queue" ("status", "next_attempt_at")`,
    );

    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "instrument_code_verified_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "instrument_code_otp_hash" character varying,
        ADD COLUMN IF NOT EXISTS "instrument_code_otp_expires_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "instrument_code_otp_sent_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "instrument_code_otp_attempts" integer NOT NULL DEFAULT 0
    `);

    await queryRunner.query(`
      ALTER TABLE "gift_card_transactions"
        ADD COLUMN IF NOT EXISTS "spentById" uuid,
        ADD COLUMN IF NOT EXISTS "businessId" uuid
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gift_card_transactions_spent_by" ON "gift_card_transactions" ("spentById")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_gift_card_transactions_business" ON "gift_card_transactions" ("businessId")`,
    );

    await queryRunner.query(`
      ALTER TABLE "voucher_transactions"
        ADD COLUMN IF NOT EXISTS "processedById" uuid,
        ADD COLUMN IF NOT EXISTS "spentById" uuid,
        ADD COLUMN IF NOT EXISTS "businessId" uuid
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_voucher_transactions_spent_by" ON "voucher_transactions" ("spentById")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_voucher_transactions_business" ON "voucher_transactions" ("businessId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_voucher_transactions_business"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_voucher_transactions_spent_by"`,
    );
    await queryRunner.query(`
      ALTER TABLE "voucher_transactions"
        DROP COLUMN IF EXISTS "businessId",
        DROP COLUMN IF EXISTS "spentById",
        DROP COLUMN IF EXISTS "processedById"
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_gift_card_transactions_business"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_gift_card_transactions_spent_by"`,
    );
    await queryRunner.query(`
      ALTER TABLE "gift_card_transactions"
        DROP COLUMN IF EXISTS "businessId",
        DROP COLUMN IF EXISTS "spentById"
    `);
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "instrument_code_otp_attempts",
        DROP COLUMN IF EXISTS "instrument_code_otp_sent_at",
        DROP COLUMN IF EXISTS "instrument_code_otp_expires_at",
        DROP COLUMN IF EXISTS "instrument_code_otp_hash",
        DROP COLUMN IF EXISTS "instrument_code_verified_at"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "email_queue"`);
  }
}
