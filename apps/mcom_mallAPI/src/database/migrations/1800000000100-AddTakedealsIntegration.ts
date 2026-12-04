import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTakedealsIntegration1800000000100 implements MigrationInterface {
  name = 'AddTakedealsIntegration1800000000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "takedeals_merchants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "externalMerchantId" character varying(160) NOT NULL,
        "name" character varying(200) NOT NULL,
        "imageUrl" character varying(2048),
        "defaultDomain" character varying(255),
        "domains" text,
        "description" text,
        "upstreamCategoryId" character varying,
        "currencyCode" character varying(8),
        "countryCodes" text,
        "isActive" boolean NOT NULL DEFAULT true,
        "deeplinkAllowed" boolean NOT NULL DEFAULT false,
        "commissionMetadata" jsonb,
        "trackingLink" character varying(2048),
        "rawPayload" jsonb,
        "lastSyncedAt" TIMESTAMP WITH TIME ZONE,
        "mcomStatus" character varying(20) NOT NULL DEFAULT 'not_reviewed',
        "mcomSectorId" character varying,
        "mcomCategoryId" character varying,
        "mcomSubCategoryId" character varying,
        "reviewNote" text,
        "reviewedBy" uuid,
        "reviewedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_takedeals_merchants" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_takedeals_merchants_external" ON "takedeals_merchants" ("externalMerchantId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_merchants_status" ON "takedeals_merchants" ("mcomStatus")`,
    );

    await queryRunner.query(
      `CREATE TABLE "takedeals_coupons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "externalCouponId" character varying(160) NOT NULL,
        "merchantId" uuid,
        "externalMerchantId" character varying(160),
        "name" character varying(300) NOT NULL,
        "code" character varying(120),
        "description" text,
        "imageUrl" character varying(2048),
        "trackingLink" character varying(2048),
        "startDate" TIMESTAMP WITH TIME ZONE,
        "endDate" TIMESTAMP WITH TIME ZONE,
        "isActive" boolean NOT NULL DEFAULT true,
        "languageCodes" text,
        "countryCodes" text,
        "upstreamCategoryIds" text,
        "rawPayload" jsonb,
        "lastSyncedAt" TIMESTAMP WITH TIME ZONE,
        "approvalStatus" character varying(20) NOT NULL DEFAULT 'pending',
        "publicationStatus" character varying(20) NOT NULL DEFAULT 'unpublished',
        "adminDisabled" boolean NOT NULL DEFAULT false,
        "reviewNote" text,
        "reviewedBy" uuid,
        "reviewedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_takedeals_coupons" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_takedeals_coupons_external" ON "takedeals_coupons" ("externalCouponId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_coupons_merchant" ON "takedeals_coupons" ("merchantId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_coupons_approval" ON "takedeals_coupons" ("approvalStatus")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_coupons_publication" ON "takedeals_coupons" ("publicationStatus")`,
    );

    await queryRunner.query(
      `CREATE TABLE "takedeals_offers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "sourceType" character varying(20) NOT NULL DEFAULT 'product_url',
        "promotionMethod" character varying(30),
        "externalMerchantId" character varying(160),
        "externalCouponId" character varying(160),
        "externalProgramId" character varying(160),
        "merchantName" character varying(200),
        "destinationUrl" character varying(2048) NOT NULL,
        "resolvedTrackingUrl" character varying(2048),
        "linkResolvedAt" TIMESTAMP WITH TIME ZONE,
        "lastLinkValidatedAt" TIMESTAMP WITH TIME ZONE,
        "subId" character varying(30),
        "title" character varying(200) NOT NULL,
        "shortDescription" text,
        "description" text,
        "images" text,
        "imageSource" character varying(500),
        "mcomSectorId" character varying,
        "mcomCategoryId" character varying,
        "mcomSubCategoryId" character varying,
        "countryCode" character varying(2) NOT NULL DEFAULT 'GB',
        "currency" character varying(8) NOT NULL DEFAULT 'GBP',
        "commissionModel" character varying(10) NOT NULL DEFAULT 'auto',
        "visibility" character varying(20) NOT NULL DEFAULT 'public',
        "allowedPlanVariantIds" jsonb NOT NULL DEFAULT '[]',
        "offerType" character varying(20) NOT NULL DEFAULT 'product',
        "campaignLabel" character varying(120),
        "placement" character varying(40) NOT NULL DEFAULT 'marketplace',
        "termsAndConditions" text,
        "startDate" TIMESTAMP WITH TIME ZONE,
        "endDate" TIMESTAMP WITH TIME ZONE,
        "approvalStatus" character varying(20) NOT NULL DEFAULT 'pending',
        "publicationStatus" character varying(20) NOT NULL DEFAULT 'unpublished',
        "upstreamActive" boolean NOT NULL DEFAULT true,
        "adminDisabled" boolean NOT NULL DEFAULT false,
        "isFeatured" boolean NOT NULL DEFAULT false,
        "displayOrder" integer NOT NULL DEFAULT 0,
        "reviewNote" text,
        "reviewedBy" uuid,
        "reviewedAt" TIMESTAMP WITH TIME ZONE,
        "createdById" uuid,
        "lastSyncedAt" TIMESTAMP WITH TIME ZONE,
        "rawPayload" jsonb,
        CONSTRAINT "PK_takedeals_offers" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_source_type" ON "takedeals_offers" ("sourceType")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_merchant" ON "takedeals_offers" ("externalMerchantId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_coupon" ON "takedeals_offers" ("externalCouponId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_takedeals_offers_subid" ON "takedeals_offers" ("subId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_type" ON "takedeals_offers" ("offerType")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_visibility" ON "takedeals_offers" ("visibility")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_approval" ON "takedeals_offers" ("approvalStatus")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_offers_publication" ON "takedeals_offers" ("publicationStatus")`,
    );

    await queryRunner.query(
      `CREATE TABLE "takedeals_clicks" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "offerId" uuid,
        "merchantId" character varying(160),
        "couponId" character varying(160),
        "clickRef" character varying(160) NOT NULL,
        "subId" character varying(30),
        "source" character varying(40),
        "placement" character varying(40),
        "destinationUrl" character varying(2048) NOT NULL,
        "trackingUrl" character varying(2048),
        "referrer" character varying(2048),
        "userAgent" character varying(512),
        "ipHash" character varying(64),
        CONSTRAINT "PK_takedeals_clicks" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_takedeals_clicks_ref" ON "takedeals_clicks" ("clickRef")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_clicks_offer" ON "takedeals_clicks" ("offerId")`,
    );

    await queryRunner.query(
      `CREATE TABLE "takedeals_sync_runs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "type" character varying(20) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'running',
        "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "finishedAt" TIMESTAMP WITH TIME ZONE,
        "itemsReceived" integer NOT NULL DEFAULT 0,
        "itemsCreated" integer NOT NULL DEFAULT 0,
        "itemsUpdated" integer NOT NULL DEFAULT 0,
        "itemsFailed" integer NOT NULL DEFAULT 0,
        "errorMessage" text,
        "watermark" character varying(255),
        CONSTRAINT "PK_takedeals_sync_runs" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_sync_runs_type" ON "takedeals_sync_runs" ("type")`,
    );

    await queryRunner.query(
      `CREATE TABLE "takedeals_click_reports" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "reportKey" character varying(400) NOT NULL,
        "date" date NOT NULL,
        "adspaceId" character varying(160),
        "merchantId" character varying(160),
        "merchantName" character varying(200),
        "couponId" character varying(160),
        "subId" character varying(30),
        "count" integer NOT NULL DEFAULT 0,
        "sourceUpdatedAt" TIMESTAMP WITH TIME ZONE,
        "rawPayload" jsonb,
        CONSTRAINT "PK_takedeals_click_reports" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_takedeals_click_reports_key" ON "takedeals_click_reports" ("reportKey")`,
    );

    await queryRunner.query(
      `CREATE TABLE "takedeals_actions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "actionId" character varying(160) NOT NULL,
        "actionNumericId" character varying(160),
        "status" character varying(20) NOT NULL,
        "type" character varying(20),
        "merchantId" character varying(160),
        "adspaceId" character varying(160),
        "programId" character varying(160),
        "couponId" character varying(160),
        "subId" character varying(30),
        "orderAmount" numeric(14,2),
        "publisherRevenue" numeric(14,2),
        "currencyCode" character varying(8),
        "advertiserPaid" boolean,
        "orderDate" TIMESTAMP WITH TIME ZONE,
        "clickId" character varying(160),
        "sourceCreatedAt" TIMESTAMP WITH TIME ZONE,
        "sourceUpdatedAt" TIMESTAMP WITH TIME ZONE,
        "rawPayload" jsonb,
        CONSTRAINT "PK_takedeals_actions" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_takedeals_actions_action" ON "takedeals_actions" ("actionId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_actions_status" ON "takedeals_actions" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_actions_merchant" ON "takedeals_actions" ("merchantId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_takedeals_actions_subid" ON "takedeals_actions" ("subId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "takedeals_actions"`);
    await queryRunner.query(`DROP TABLE "takedeals_click_reports"`);
    await queryRunner.query(`DROP TABLE "takedeals_sync_runs"`);
    await queryRunner.query(`DROP TABLE "takedeals_clicks"`);
    await queryRunner.query(`DROP TABLE "takedeals_offers"`);
    await queryRunner.query(`DROP TABLE "takedeals_coupons"`);
    await queryRunner.query(`DROP TABLE "takedeals_merchants"`);
  }
}
