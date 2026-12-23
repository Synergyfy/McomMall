import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Stores owner-approved OTP authorisations for using a gift card or voucher
 * at checkout when it does not belong to the signed-in shopper, plus the
 * order that ultimately consumed it.
 */
export class AddInstrumentCheckoutAuthorization1800000000170
  implements MigrationInterface
{
  name = 'AddInstrumentCheckoutAuthorization1800000000170';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "instrument_checkout_authorizations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "instrument_type" character varying(20) NOT NULL,
        "instrument_id" uuid NOT NULL,
        "requester_id" uuid NOT NULL,
        "owner_id" uuid,
        "owner_email" character varying(320) NOT NULL,
        "otp_hash" character varying,
        "otp_expires_at" timestamptz,
        "otp_attempts" integer NOT NULL DEFAULT 0,
        "verified_at" timestamptz,
        "verification_expires_at" timestamptz,
        "used_at" timestamptz,
        "order_id" uuid,
        "used_amount" bigint,
        CONSTRAINT "PK_instrument_checkout_authorizations" PRIMARY KEY ("id"),
        CONSTRAINT "FK_instrument_checkout_auth_requester"
          FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_instrument_checkout_auth_owner"
          FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_instrument_checkout_auth_instrument_requester"
        ON "instrument_checkout_authorizations" ("instrument_type", "instrument_id", "requester_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_instrument_checkout_auth_requester"
        ON "instrument_checkout_authorizations" ("requester_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_instrument_checkout_auth_order"
        ON "instrument_checkout_authorizations" ("order_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_instrument_checkout_auth_order"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_instrument_checkout_auth_requester"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_instrument_checkout_auth_instrument_requester"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "instrument_checkout_authorizations"`,
    );
  }
}
