import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Access passes: a prepaid, fixed-duration entitlement that is separate from
 * plan subscriptions/memberships.
 *
 * Creates the catalogue, code inventory, grant ledger, checkout attempts,
 * immutable grant events, email outbox and upstream sync-event tables. No
 * existing table is altered; a pass is always additive to the plan model.
 */
export class AddAccessPasses1800000000070 implements MigrationInterface {
  name = 'AddAccessPasses1800000000070';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Enums ───────────────────────────────────────────────────────────────
    await queryRunner.query(
      `CREATE TYPE "access_pass_plans_visibility_enum" AS ENUM ('public', 'hidden')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_codes_status_enum" AS ENUM ('active', 'exhausted', 'revoked', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_grants_source_enum" AS ENUM ('purchase', 'code', 'admin', 'central')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_grants_status_enum" AS ENUM ('active', 'expired', 'revoked')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_grant_events_event_type_enum" AS ENUM ('granted', 'extended', 'revoked', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_grant_events_source_enum" AS ENUM ('purchase', 'code', 'admin', 'central')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_checkouts_provider_enum" AS ENUM ('stripe', 'paypal', 'mcom_wallet', 'free')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_checkouts_status_enum" AS ENUM ('pending', 'paid', 'failed', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_email_outbox_type_enum" AS ENUM ('code_delivery', 'revocation_notice')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_email_outbox_status_enum" AS ENUM ('pending', 'processing', 'sent', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TYPE "access_pass_sync_events_status_enum" AS ENUM ('received', 'processing', 'applied', 'ignored', 'failed')`,
    );

    // ── Catalogue ───────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_plans" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "name" character varying NOT NULL,
        "slug" character varying NOT NULL,
        "description" text,
        "price" bigint NOT NULL DEFAULT 0,
        "currency" character varying(3) NOT NULL DEFAULT 'GBP',
        "duration_days" integer NOT NULL,
        "features" text,
        "configuration" jsonb NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "purchase_enabled" boolean NOT NULL DEFAULT true,
        "code_redemption_enabled" boolean NOT NULL DEFAULT true,
        "visibility" "access_pass_plans_visibility_enum" NOT NULL DEFAULT 'public',
        "is_snapshot" boolean NOT NULL DEFAULT false,
        "external_plan_id" character varying,
        "metadata" jsonb,
        CONSTRAINT "PK_access_pass_plans" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_access_pass_plans_slug" UNIQUE ("slug"),
        CONSTRAINT "CHK_access_pass_plans_price" CHECK ("price" >= 0),
        CONSTRAINT "CHK_access_pass_plans_duration" CHECK ("duration_days" > 0)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_plans_active" ON "access_pass_plans" ("is_active", "purchase_enabled")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_plans_external" ON "access_pass_plans" ("external_plan_id")`,
    );

    // ── Code inventory ──────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_codes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "code" character varying NOT NULL,
        "plan_id" uuid NOT NULL,
        "assigned_email" character varying,
        "assigned_user_id" uuid,
        "restrict_to_assigned_user" boolean NOT NULL DEFAULT false,
        "status" "access_pass_codes_status_enum" NOT NULL DEFAULT 'active',
        "max_uses" integer NOT NULL DEFAULT 1,
        "times_used" integer NOT NULL DEFAULT 0,
        "expires_at" TIMESTAMP WITH TIME ZONE,
        "note" text,
        "created_by_admin_id" uuid,
        "last_used_at" TIMESTAMP WITH TIME ZONE,
        "email_sent_at" TIMESTAMP WITH TIME ZONE,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        "revoked_reason" text,
        "revoked_by_admin_id" uuid,
        CONSTRAINT "PK_access_pass_codes" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_access_pass_codes_code" UNIQUE ("code"),
        CONSTRAINT "FK_access_pass_codes_plan" FOREIGN KEY ("plan_id")
          REFERENCES "access_pass_plans"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_access_pass_codes_assigned_user" FOREIGN KEY ("assigned_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_access_pass_codes_max_uses" CHECK ("max_uses" > 0),
        CONSTRAINT "CHK_access_pass_codes_times_used" CHECK ("times_used" >= 0 AND "times_used" <= "max_uses")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_codes_status_expiry" ON "access_pass_codes" ("status", "expires_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_codes_plan_status" ON "access_pass_codes" ("plan_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_codes_assigned_email" ON "access_pass_codes" ("assigned_email")`,
    );

    // ── Grant ledger ────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_grants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "user_id" uuid NOT NULL,
        "plan_id" uuid,
        "code_id" uuid,
        "source" "access_pass_grants_source_enum" NOT NULL,
        "status" "access_pass_grants_status_enum" NOT NULL DEFAULT 'active',
        "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "plan_name" character varying NOT NULL,
        "duration_days" integer NOT NULL,
        "features" text,
        "configuration" jsonb NOT NULL,
        "price" bigint NOT NULL DEFAULT 0,
        "currency" character varying(3) NOT NULL DEFAULT 'GBP',
        "transaction_id" character varying,
        "payment_provider" character varying,
        "granted_by_admin_id" uuid,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        "revoked_reason" text,
        "revoked_by_admin_id" uuid,
        "external_plan_id" character varying,
        "metadata" jsonb,
        CONSTRAINT "PK_access_pass_grants" PRIMARY KEY ("id"),
        CONSTRAINT "FK_access_pass_grants_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_access_pass_grants_plan" FOREIGN KEY ("plan_id")
          REFERENCES "access_pass_plans"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_access_pass_grants_code" FOREIGN KEY ("code_id")
          REFERENCES "access_pass_codes"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_access_pass_grants_granted_by" FOREIGN KEY ("granted_by_admin_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_access_pass_grants_revoked_by" FOREIGN KEY ("revoked_by_admin_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_access_pass_grants_window" CHECK ("expires_at" > "starts_at")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_grants_user_status_expiry" ON "access_pass_grants" ("user_id", "status", "expires_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_grants_plan" ON "access_pass_grants" ("plan_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_grants_transaction" ON "access_pass_grants" ("transaction_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_grants_source" ON "access_pass_grants" ("source")`,
    );
    // One live grant per user/plan. Expired or revoked rows do not block a
    // later renewal from creating a fresh grant.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_access_pass_grants_active_plan"
         ON "access_pass_grants" ("user_id", "plan_id")
         WHERE "status" = 'active'`,
    );

    // ── Checkout attempts ───────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_checkouts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "user_id" uuid NOT NULL,
        "plan_id" uuid NOT NULL,
        "provider" "access_pass_checkouts_provider_enum" NOT NULL,
        "status" "access_pass_checkouts_status_enum" NOT NULL DEFAULT 'pending',
        "amount" bigint NOT NULL,
        "currency" character varying(3) NOT NULL DEFAULT 'GBP',
        "idempotency_key" character varying NOT NULL,
        "charge_id" character varying,
        "provider_ref" character varying,
        "grant_id" uuid,
        "failure_reason" text,
        "metadata" jsonb,
        CONSTRAINT "PK_access_pass_checkouts" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_access_pass_checkouts_idempotency" UNIQUE ("idempotency_key"),
        CONSTRAINT "FK_access_pass_checkouts_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_access_pass_checkouts_plan" FOREIGN KEY ("plan_id")
          REFERENCES "access_pass_plans"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_access_pass_checkouts_grant" FOREIGN KEY ("grant_id")
          REFERENCES "access_pass_grants"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_checkouts_user_status" ON "access_pass_checkouts" ("user_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_checkouts_charge" ON "access_pass_checkouts" ("charge_id")`,
    );

    // ── Immutable grant audit ───────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_grant_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "grant_id" uuid NOT NULL,
        "event_type" "access_pass_grant_events_event_type_enum" NOT NULL,
        "source" "access_pass_grant_events_source_enum",
        "code_id" uuid,
        "checkout_id" uuid,
        "transaction_id" character varying,
        "delta_days" integer,
        "expires_at_before" TIMESTAMP WITH TIME ZONE,
        "expires_at_after" TIMESTAMP WITH TIME ZONE,
        "actor_admin_id" uuid,
        "metadata" jsonb,
        CONSTRAINT "PK_access_pass_grant_events" PRIMARY KEY ("id"),
        CONSTRAINT "FK_access_pass_grant_events_grant" FOREIGN KEY ("grant_id")
          REFERENCES "access_pass_grants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_access_pass_grant_events_actor" FOREIGN KEY ("actor_admin_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_grant_events_grant" ON "access_pass_grant_events" ("grant_id", "created_at")`,
    );

    // ── Durable email outbox ────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_email_outbox" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "type" "access_pass_email_outbox_type_enum" NOT NULL,
        "recipient_email" character varying NOT NULL,
        "dedupe_key" character varying NOT NULL,
        "payload" jsonb NOT NULL,
        "status" "access_pass_email_outbox_status_enum" NOT NULL DEFAULT 'pending',
        "attempts" integer NOT NULL DEFAULT 0,
        "max_attempts" integer NOT NULL DEFAULT 5,
        "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_error" text,
        "sent_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_access_pass_email_outbox" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_access_pass_email_outbox_dedupe" UNIQUE ("dedupe_key")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_email_outbox_status_next" ON "access_pass_email_outbox" ("status", "next_attempt_at")`,
    );

    // ── Upstream sync dedupe ────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "access_pass_sync_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "event_id" character varying NOT NULL,
        "event_type" character varying NOT NULL,
        "status" "access_pass_sync_events_status_enum" NOT NULL DEFAULT 'received',
        "payload" jsonb NOT NULL,
        "error" text,
        "processed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_access_pass_sync_events" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_access_pass_sync_events_event" UNIQUE ("event_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_access_pass_sync_events_status" ON "access_pass_sync_events" ("status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "access_pass_sync_events"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "access_pass_email_outbox"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "access_pass_grant_events"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "access_pass_checkouts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "access_pass_grants"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "access_pass_codes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "access_pass_plans"`);

    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_sync_events_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_email_outbox_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_email_outbox_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_checkouts_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_checkouts_provider_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_grant_events_source_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_grant_events_event_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_grants_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_grants_source_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_codes_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "access_pass_plans_visibility_enum"`,
    );
  }
}
