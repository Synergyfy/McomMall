import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dynamic dashboard navigation access control.
 *
 * - control: singleton holding the global revision used for concurrency + caching
 * - states: per-surface raw flags (missing row means enabled)
 * - audit_logs: immutable change + effective-impact history
 */
export class AddDashboardAccessControl1800000000130
  implements MigrationInterface
{
  name = 'AddDashboardAccessControl1800000000130';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "dashboard_access_control" (
        "id" integer NOT NULL DEFAULT 1,
        "version" integer NOT NULL DEFAULT 0,
        "updated_by" uuid,
        "updated_by_name" character varying(200),
        "updated_by_email" character varying(320),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dashboard_access_control" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_dashboard_access_control_singleton" CHECK ("id" = 1),
        CONSTRAINT "CHK_dashboard_access_control_version" CHECK ("version" >= 0)
      )
    `);
    await queryRunner.query(`
      INSERT INTO "dashboard_access_control" ("id", "version")
      VALUES (1, 0)
      ON CONFLICT ("id") DO NOTHING
    `);

    await queryRunner.query(`
      CREATE TABLE "dashboard_access_states" (
        "surface" character varying(16) NOT NULL,
        "entity_type" character varying(16) NOT NULL,
        "entity_key" character varying(128) NOT NULL,
        "enabled" boolean NOT NULL DEFAULT true,
        "updated_by" uuid,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dashboard_access_states" PRIMARY KEY ("surface", "entity_type", "entity_key"),
        CONSTRAINT "CHK_dashboard_access_states_surface" CHECK ("surface" IN ('customer', 'business')),
        CONSTRAINT "CHK_dashboard_access_states_type" CHECK ("entity_type" IN ('section', 'page'))
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dashboard_access_states_surface" ON "dashboard_access_states" ("surface")
    `);

    await queryRunner.query(`
      CREATE TABLE "dashboard_access_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "version" integer NOT NULL,
        "actor_id" uuid,
        "actor_name" character varying(200),
        "actor_email" character varying(320),
        "catalog_version" character varying(64) NOT NULL,
        "changes" jsonb NOT NULL,
        "summary" jsonb NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dashboard_access_audit_logs" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dashboard_access_audit_version" ON "dashboard_access_audit_logs" ("version" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "dashboard_access_audit_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dashboard_access_states"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dashboard_access_control"`);
  }
}
