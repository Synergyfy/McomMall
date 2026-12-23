import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test', 'staging')
    .default('development'),
  PORT: Joi.number().default(3000),

  // Mandatory secrets - the application must fail fast if these are missing.
  COOKIE_SECRET: Joi.string().required(),
  // Optional direct-provider credentials. MCOM Pay (Central Hub) is the
  // default payment rail and owns the Stripe/PayPal merchant accounts.
  STRIPE_SECRET_KEY: Joi.string().allow('').optional(),
  PAYPAL_CLIENT_ID: Joi.string().allow('').optional(),
  PAYPAL_CLIENT_SECRET: Joi.string().allow('').optional(),

  // MCOM Wallet (centralized payments via MCOM Solutions) — required when
  // MCOM_WALLET_ENABLED is not explicitly 'false'.
  MCOM_SOLUTIONS_URL: Joi.string().uri().allow('').optional(),
  MCOM_SOLUTIONS_BACKEND_URL: Joi.string().uri().allow('').optional(),
  MCOM_SOLUTIONS_FRONTEND_URL: Joi.string().uri().allow('').optional(),
  MCOM_CLIENT_ID: Joi.string().allow('').optional(),
  MCOM_CLIENT_SECRET: Joi.string().allow('').optional(),
  MCOM_HMAC_SECRET: Joi.string().allow('').optional(),
  // Ecosystem service mesh (zero-hop M2M).
  MCOM_REWARDS_MESH_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MCOM_REWARDS_CLIENT_ID: Joi.string().allow('').optional(),
  MCOM_ALLOWED_CALLERS: Joi.string().allow('').optional(),
  MCOM_SERVICE_SCOPES: Joi.string().allow('').optional(),
  // Partner instrument/template/catalogue rollout flags (default: off).
  MALL_PARTNER_TEMPLATES_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MALL_PARTNER_SCOPED_INSTRUMENTS_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MALL_PARTNER_GLOBAL_CATALOG_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MCOM_PLATFORM_CALLERS: Joi.string().allow('').optional(),
  MALL_PARTNER_RATE_LIMIT_PER_MINUTE: Joi.number().min(1).optional(),
  // Coupon-voucher alignment flags (money-engine defaults: on).
  FEATURE_FUNCTIONAL_TYPE_ENFORCEMENT: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  FEATURE_MONEY_VOUCHER_CHECKOUT: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  FEATURE_DEALS_HUB: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  FEATURE_CASHBACK_CAP: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  FEATURE_LEDGER_CONSOLIDATION: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MCOM_WALLET_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MCOM_PAY_SPLITS_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MCOM_PAY_ENABLED: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  MCOM_WEBHOOK_SECRET: Joi.string().allow('').optional(),
  // Central -> Mall profile propagation (Profile Update Endpoint).
  MCOM_PROFILE_WEBHOOK_SECRET: Joi.string().allow('').optional(),
  MCOM_MEMBERSHIP_WEBHOOK_SECRET: Joi.string().allow('').optional(),
  MCOM_MEMBERSHIP_PLAN_MAP: Joi.string().allow('').optional(),
  MCOM_PROFILE_SYNC_HMAC_FALLBACK: Joi.string()
    .valid('true', 'false', 'True', 'False', 'TRUE', 'FALSE')
    .allow('')
    .optional(),
  // Embedded Solutions card top-up (proxied user-scoped top-up APIs).
  TOKEN_ENCRYPTION_KEY: Joi.string().allow('').optional(),
  MCOM_SOLUTIONS_STRIPE_PUBLISHABLE_KEY: Joi.string().allow('').optional(),

  // Checkout ownership OTP windows (optional; defaults are 10 / 30 minutes).
  INSTRUMENT_CHECKOUT_OTP_TTL_MINUTES: Joi.number().optional(),
  INSTRUMENT_CHECKOUT_VERIFICATION_TTL_MINUTES: Joi.number().optional(),

  // Outbound email is optional; when unset, emails are logged instead of sent.
  RESEND_API_KEY: Joi.string().allow('').optional(),
  SMTP_HOST: Joi.string().allow('').optional(),
  SMTP_PORT: Joi.alternatives().try(Joi.number(), Joi.string().allow('')).optional(),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASS: Joi.string().allow('').optional(),
  SMTP_FROM: Joi.string().allow('').optional(),
  EMAIL_USER: Joi.string().allow('').optional(),
  EMAIL_PASSWORD: Joi.string().allow('').optional(),
  EMAIL_FROM: Joi.string().allow('').optional(),
  EMAIL_HOST: Joi.string().allow('').optional(),
  EMAIL_PORT: Joi.number().optional(),
  EMAIL_SECURE: Joi.string().valid('true', 'false').allow('').optional(),

  // Royal Mail integration is optional; pricing falls back to DB rates when
  // credentials are not configured.
  ROYAL_MAIL_CLIENT_ID: Joi.string().allow('').optional(),
  ROYAL_MAIL_CLIENT_SECRET: Joi.string().allow('').optional(),
});
