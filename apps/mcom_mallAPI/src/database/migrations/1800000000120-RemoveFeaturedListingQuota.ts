import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Featured-listing slots are no longer part of a plan or access-pass quota.
 * Remove the key from stored configurations and entitlement snapshots.
 */
export class RemoveFeaturedListingQuota1800000000120
  implements MigrationInterface
{
  name = 'RemoveFeaturedListingQuota1800000000120';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.removeKey(queryRunner, 'plan_variants');
    await this.removeKey(queryRunner, 'access_pass_plans');
    await this.removeKey(queryRunner, 'access_pass_grants');

    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public.tiers') IS NOT NULL THEN
          UPDATE "tiers"
          SET "configuration" = jsonb_set(
            "configuration",
            '{quotas}',
            ("configuration"->'quotas') - 'featuredListingAllowance',
            false
          )
          WHERE "configuration" ? 'quotas'
            AND ("configuration"->'quotas') ? 'featuredListingAllowance';
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.restoreKey(queryRunner, 'plan_variants');
    await this.restoreKey(queryRunner, 'access_pass_plans');
    await this.restoreKey(queryRunner, 'access_pass_grants');

    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('public.tiers') IS NOT NULL THEN
          UPDATE "tiers"
          SET "configuration" = jsonb_set(
            "configuration",
            '{quotas}',
            ("configuration"->'quotas') || '{"featuredListingAllowance": 0}'::jsonb,
            false
          )
          WHERE "configuration" ? 'quotas';
        END IF;
      END $$;
    `);
  }

  private async removeKey(queryRunner: QueryRunner, table: string) {
    await queryRunner.query(`
      UPDATE "${table}"
      SET "configuration" = jsonb_set(
        "configuration",
        '{quotas}',
        ("configuration"->'quotas') - 'featuredListingAllowance',
        false
      )
      WHERE "configuration" ? 'quotas'
        AND ("configuration"->'quotas') ? 'featuredListingAllowance';
    `);
  }

  private async restoreKey(queryRunner: QueryRunner, table: string) {
    await queryRunner.query(`
      UPDATE "${table}"
      SET "configuration" = jsonb_set(
        "configuration",
        '{quotas}',
        ("configuration"->'quotas') || '{"featuredListingAllowance": 0}'::jsonb,
        false
      )
      WHERE "configuration" ? 'quotas';
    `);
  }
}
