import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Team management was removed from the product. The tables were originally
 * created by schema synchronisation, so this migration drops them idempotently.
 */
export class DropTeamTables1800000000110 implements MigrationInterface {
  name = 'DropTeamTables1800000000110';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "team_members" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "team_invites" CASCADE`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."team_members_role_enum" CASCADE`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."team_members_status_enum" CASCADE`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."team_invites_role_enum" CASCADE`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."team_invites_status_enum" CASCADE`,
    );
  }

  public async down(): Promise<void> {
    // The removed feature was replaced by nothing, so there is no safe
    // automatic rollback. Restore the previous release to recreate the tables.
  }
}
