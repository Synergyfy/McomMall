import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Standalone MCOM promotions. Separate from the Awin/affiliate offer tables so
 * the affiliate module can stay configured for later use.
 */
export class AddPromotionOffers1800000000080 implements MigrationInterface {
  name = 'AddPromotionOffers1800000000080';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "promotion_offers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "name" character varying(200) NOT NULL,
        "offeringType" character varying(20) NOT NULL DEFAULT 'product',
        "sector" character varying,
        "sectorId" character varying,
        "category" character varying,
        "categoryId" character varying,
        "subCategory" character varying,
        "subCategoryId" character varying,
        "brand" character varying,
        "tags" text,
        "shortDescription" text,
        "description" text,
        "images" text,
        "price" bigint,
        "salePrice" bigint,
        "currency" character varying(8) NOT NULL DEFAULT 'GBP',
        "destinationUrl" character varying(2048) NOT NULL,
        "availability" character varying(20) NOT NULL DEFAULT 'all',
        "status" character varying(20) NOT NULL DEFAULT 'draft',
        "startDate" TIMESTAMP WITH TIME ZONE,
        "endDate" TIMESTAMP WITH TIME ZONE,
        "termsAndConditions" text,
        "isFeatured" boolean NOT NULL DEFAULT false,
        "displayOrder" integer NOT NULL DEFAULT '0',
        "metadata" jsonb,
        "createdById" uuid,
        CONSTRAINT "PK_promotion_offers" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_type" ON "promotion_offers" ("offeringType")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_availability" ON "promotion_offers" ("availability")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_status" ON "promotion_offers" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_sector_id" ON "promotion_offers" ("sectorId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_category_id" ON "promotion_offers" ("categoryId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_offers_subcategory_id" ON "promotion_offers" ("subCategoryId")`,
    );

    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "promotion_offer_businesses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "offerId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        CONSTRAINT "PK_promotion_offer_businesses" PRIMARY KEY ("id"),
        CONSTRAINT "FK_promotion_offer_businesses_offer" FOREIGN KEY ("offerId") REFERENCES "promotion_offers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_promotion_offer_businesses_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_promotion_offer_business" ON "promotion_offer_businesses" ("offerId", "businessId")`,
    );

    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "business_promotion_offers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "businessId" uuid NOT NULL,
        "offerId" uuid NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "importedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "removedAt" TIMESTAMP WITH TIME ZONE,
        "importedByUserId" uuid,
        CONSTRAINT "PK_business_promotion_offers" PRIMARY KEY ("id"),
        CONSTRAINT "FK_business_promotion_offers_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_business_promotion_offers_offer" FOREIGN KEY ("offerId") REFERENCES "promotion_offers"("id") ON DELETE CASCADE
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_promotion_offer" ON "business_promotion_offers" ("businessId", "offerId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_business_promotion_offers_active" ON "business_promotion_offers" ("businessId", "isActive")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "business_promotion_offers"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "promotion_offer_businesses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "promotion_offers"`);
  }
}
