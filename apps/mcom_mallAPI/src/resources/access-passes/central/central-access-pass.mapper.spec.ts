import { CentralAccessPassMapper } from './central-access-pass.mapper';

function cataloguePlan(overrides: Record<string, any> = {}) {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: '7-Day Mall Pass',
    slug: 'mall-7day-pass',
    externalPlanId: 'mall-7day-pass',
    durationDays: 7,
    features: [],
    configuration: {
      quotas: { maxProducts: 50 },
      featureFlags: { advancedAnalytics: true },
      disabledNavIds: [],
    },
    price: 0,
    currency: 'GBP',
    isActive: true,
    purchaseEnabled: true,
    codeRedemptionEnabled: true,
    ...overrides,
  };
}

function makeRepo(plan: any, opts: { nameMatches?: any[] } = {}) {
  return {
    findOne: jest.fn(async ({ where }: any) => {
      if (!plan) return null;
      if (where.id) return where.id === plan.id ? plan : null;
      if (where.externalPlanId) {
        return where.externalPlanId === plan.externalPlanId ? plan : null;
      }
      if (where.slug) return where.slug === plan.slug ? plan : null;
      return null;
    }),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(opts.nameMatches ?? []),
    })),
    create: jest.fn((input: any) => ({ ...input, id: 'snapshot-1' })),
    save: jest.fn(async (input: any) => input),
  } as any;
}

describe('CentralAccessPassMapper', () => {
  it('maps a stable externalPlanId to the local plan', async () => {
    const plan = cataloguePlan();
    const mapper = new CentralAccessPassMapper(makeRepo(plan));

    const result = await mapper.resolve({
      id: 'pkg-1',
      platform: 'MCOM Mall',
      packageName: '7-Day Mall Pass',
      externalPlanId: 'mall-7day-pass',
      planType: 'ACCESS',
      status: 'active',
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    });

    expect(result?.plan).toBe(plan);
    expect(result?.transactionId).toBe('CENTRAL-pkg-1');
    expect(result?.createdSnapshot).toBe(false);
  });

  it('maps a legacy local UUID through the id fallback', async () => {
    const plan = cataloguePlan({ externalPlanId: null });
    const mapper = new CentralAccessPassMapper(makeRepo(plan));

    const result = await mapper.resolve({
      id: 'pkg-1',
      platform: 'mall',
      packageName: '7-Day Mall Pass',
      externalPlanId: plan.id,
      planType: 'ACCESS',
      status: 'active',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });

    expect(result?.plan).toBe(plan);
  });

  it('ignores membership-bundled packages', async () => {
    const plan = cataloguePlan();
    const mapper = new CentralAccessPassMapper(makeRepo(plan));

    const result = await mapper.resolve({
      id: 'pkg-1',
      platform: 'MCOM Mall',
      packageName: 'Vendor Pro',
      externalPlanId: 'mall-pro-vendor',
      planType: 'MEMBERSHIP_INCLUDED',
      status: 'active',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });

    expect(result).toBeNull();
  });

  it('ignores an unknown package from another platform', async () => {
    const mapper = new CentralAccessPassMapper(makeRepo(null));

    const result = await mapper.resolve({
      id: 'pkg-1',
      platform: 'MCOM Rewards',
      packageName: 'Rewards Plus',
      externalPlanId: 'rewards-plus',
      planType: 'ACCESS',
      status: 'active',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });

    expect(result).toBeNull();
  });

  it('creates a hidden snapshot for an unmapped Mall access pass', async () => {
    const repo = makeRepo(null);
    const mapper = new CentralAccessPassMapper(repo);

    const result = await mapper.resolve({
      id: 'pkg-1',
      platform: 'MCOM Mall',
      packageName: 'Mystery Pass',
      externalPlanId: 'mystery-pass',
      planType: 'ACCESS',
      status: 'active',
      limits: { maxProducts: 3 },
      expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });

    expect(result?.createdSnapshot).toBe(true);
    expect(result?.plan.slug).toBe('central-snapshot-mystery-pass');
    expect(result?.plan.isSnapshot).toBe(true);
    expect(result?.plan.purchaseEnabled).toBe(false);
    expect(result?.plan.configuration.quotas.maxProducts).toBe(3);
  });
});
