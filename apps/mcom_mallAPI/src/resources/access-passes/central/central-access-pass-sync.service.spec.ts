// @nestjs/schedule v12 ships ESM-only; stub the decorator surface for Jest.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *', EVERY_HOUR: '0 * * * *' },
}));

import { CentralAccessPassSyncService } from './central-access-pass-sync.service';

function resolvedPackage() {
  return {
    package: { id: 'pkg-1', planType: 'ACCESS', source: 'direct' },
    plan: {
      id: 'plan-1',
      name: '7-Day Mall Pass',
      features: ['Priority search'],
      configuration: {
        quotas: { maxProducts: 50 },
        featureFlags: { advancedAnalytics: true },
        disabledNavIds: [],
      },
    },
    packageId: 'pkg-1',
    transactionId: 'CENTRAL-pkg-1',
    externalPlanId: 'mall-7day-pass',
    expiresAt: new Date(Date.now() + 7 * 86_400_000),
    createdSnapshot: false,
  } as any;
}

describe('CentralAccessPassSyncService', () => {
  let mapper: any;
  let grants: any;
  let service: CentralAccessPassSyncService;

  beforeEach(() => {
    mapper = {
      resolve: jest.fn(),
      resolveTransactionId: jest.fn(),
    };
    grants = {
      reconcileCentralGrant: jest.fn(),
      revokeCentralGrantsExcept: jest.fn().mockResolvedValue(0),
    };
    service = new CentralAccessPassSyncService(
      {} as any,
      mapper as any,
      grants as any,
    );
  });

  it('materialises a Mall access-pass package', async () => {
    const resolved = resolvedPackage();
    mapper.resolve.mockResolvedValue(resolved);
    grants.reconcileCentralGrant.mockResolvedValue({
      outcome: 'granted',
      grant: { id: 'grant-1' },
    });

    const result = await service.reconcileFromLogin({
      localUserId: 'user-1',
      centralUserId: 'usr_1',
      packages: [
        {
          id: 'pkg-1',
          platform: 'MCOM Mall',
          externalPlanId: 'mall-7day-pass',
          planType: 'ACCESS',
          status: 'active',
        },
      ],
    });

    expect(result.checked).toBe(true);
    expect(result.applied).toHaveLength(1);
    expect(result.applied[0]).toMatchObject({
      planName: '7-Day Mall Pass',
      source: 'central',
      externalPlanId: 'mall-7day-pass',
      centralPackageId: 'pkg-1',
      quotas: { maxProducts: 50 },
      limits: { advancedAnalytics: true },
    });
    expect(grants.reconcileCentralGrant).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        transactionId: 'CENTRAL-pkg-1',
        externalPlanId: 'mall-7day-pass',
        metadata: expect.objectContaining({ centralPackageId: 'pkg-1' }),
      }),
    );
    expect(grants.revokeCentralGrantsExcept).toHaveBeenCalledWith(
      'user-1',
      new Set(['CENTRAL-pkg-1']),
    );
  });

  it('does not revoke when the payload has no package list', async () => {
    const result = await service.reconcileFromLogin({
      localUserId: 'user-1',
      packages: null,
    });

    expect(result.checked).toBe(false);
    expect(result.reason).toBe('no_packages');
    expect(grants.revokeCentralGrantsExcept).not.toHaveBeenCalled();
  });

  it('keeps an existing grant when mapping throws', async () => {
    mapper.resolve.mockRejectedValue(new Error('boom'));
    mapper.resolveTransactionId.mockReturnValue('CENTRAL-pkg-1');

    await service.reconcileFromLogin({
      localUserId: 'user-1',
      packages: [{ id: 'pkg-1', platform: 'MCOM Mall' }],
    });

    expect(grants.revokeCentralGrantsExcept).toHaveBeenCalledWith(
      'user-1',
      new Set(['CENTRAL-pkg-1']),
    );
  });

  it('marks a centrally-covered pass as satisfied by a local grant', async () => {
    mapper.resolve.mockResolvedValue(resolvedPackage());
    grants.reconcileCentralGrant.mockResolvedValue({
      outcome: 'satisfied_by_local',
      grant: { id: 'local-grant' },
    });

    const result = await service.reconcileFromLogin({
      localUserId: 'user-1',
      packages: [
        {
          id: 'pkg-1',
          platform: 'MCOM Mall',
          externalPlanId: 'mall-7day-pass',
          planType: 'ACCESS',
        },
      ],
    });

    expect(result.applied).toHaveLength(0);
    expect(result.satisfiedByLocal).toBe(1);
  });
});
