// @nestjs/schedule v12 ships ESM-only; stub the decorator surface for Jest.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *', EVERY_HOUR: '0 * * * *' },
}));

import { AccessPassEntitlementService } from './access-pass-entitlement.service';
import { AccessPassGrant } from '../entities/access-pass-grant.entity';
import {
  AccessPassGrantStatus,
  AccessPassSource,
} from '../enums/access-pass.enums';

function grant(overrides: Partial<AccessPassGrant> = {}): AccessPassGrant {
  const now = Date.now();
  return {
    id: 'grant-1',
    planId: 'plan-1',
    planName: 'Summer Boost',
    source: AccessPassSource.ADMIN,
    status: AccessPassGrantStatus.ACTIVE,
    startsAt: new Date(now - 86_400_000),
    expiresAt: new Date(now + 2 * 86_400_000 + 60_000),
    features: ['5 products'],
    configuration: {
      quotas: { maxProducts: 5 },
      featureFlags: { advancedAnalytics: true },
      disabledNavIds: ['nav.marketplace'],
    },
    price: 0,
    currency: 'GBP',
    codeId: null,
    transactionId: null,
    ...overrides,
  } as unknown as AccessPassGrant;
}

describe('AccessPassEntitlementService', () => {
  it('reports no access when no pass is active', async () => {
    const grants = { findActiveGrants: jest.fn().mockResolvedValue([]) };
    const service = new AccessPassEntitlementService(grants as any);

    await expect(service.getMe('user-1')).resolves.toEqual({
      hasAccess: false,
      source: 'none',
      pass: null,
      passes: [],
    });
  });

  it('returns the latest-expiring pass as effective and exposes nav ids', async () => {
    const first = grant();
    const grants = {
      findActiveGrants: jest.fn().mockResolvedValue([first]),
    };
    const service = new AccessPassEntitlementService(grants as any);

    const result = await service.getMe('user-1');

    expect(result.hasAccess).toBe(true);
    expect(result.source).toBe('access_pass');
    expect(result.pass).toMatchObject({
      planName: 'Summer Boost',
      source: 'admin',
      features: ['5 products'],
      disabledNavIds: ['nav.marketplace'],
    });
    expect(result.pass?.daysRemaining).toBeGreaterThan(0);
  });
});
