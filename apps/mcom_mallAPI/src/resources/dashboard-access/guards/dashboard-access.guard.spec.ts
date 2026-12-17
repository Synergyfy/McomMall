import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ACCESS_ERROR_CODES } from '@mcommall/dashboard-access';
import { DASHBOARD_PAGE_METADATA } from '../dashboard-access.constants';
import { DashboardAccessGuard } from './dashboard-access.guard';

function contextFor(user: any) {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as any;
}

function setup(options: {
  pageKey?: string;
  publicRoute?: boolean;
  user?: any;
  decision?: any;
  decisionError?: Error;
}) {
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => {
      if (key === DASHBOARD_PAGE_METADATA) return options.pageKey;
      if (key === 'isPublic') return Boolean(options.publicRoute);
      return undefined;
    }),
  } as unknown as Reflector;
  const accessService = {
    getPageDecision:
      options.decisionError
        ? jest.fn().mockRejectedValue(options.decisionError)
        : jest.fn().mockResolvedValue(
            options.decision ?? {
              allowed: true,
              pageKey: options.pageKey,
              sectionKey: 'main',
              hiddenBy: [],
            },
          ),
  };
  return {
    guard: new DashboardAccessGuard(reflector, accessService as any),
    accessService,
  };
}

describe('DashboardAccessGuard', () => {
  it('allows routes without dashboard page metadata', async () => {
    const { guard, accessService } = setup({ user: { id: 'u1', role: 'owner' } });
    await expect(guard.canActivate(contextFor({ id: 'u1', role: 'owner' }))).resolves.toBe(true);
    expect(accessService.getPageDecision).not.toHaveBeenCalled();
  });

  it('allows public routes without evaluating access', async () => {
    const { guard, accessService } = setup({
      pageKey: 'service.bookings',
      publicRoute: true,
    });
    await expect(guard.canActivate(contextFor(undefined))).resolves.toBe(true);
    expect(accessService.getPageDecision).not.toHaveBeenCalled();
  });

  it('requires an authenticated user for decorated non-public routes', async () => {
    const { guard } = setup({ pageKey: 'service.bookings' });
    await expect(guard.canActivate(contextFor(undefined))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('never blocks admin accounts', async () => {
    const { guard, accessService } = setup({
      pageKey: 'service.bookings',
      user: { id: 'admin', role: 'admin' },
    });
    await expect(
      guard.canActivate(contextFor({ id: 'admin', role: 'admin' })),
    ).resolves.toBe(true);
    expect(accessService.getPageDecision).not.toHaveBeenCalled();
  });

  it('skips page keys that do not exist on the caller surface', async () => {
    const { guard, accessService } = setup({
      pageKey: 'main.discover',
      user: { id: 'owner', role: 'owner' },
    });
    await expect(
      guard.canActivate(contextFor({ id: 'owner', role: 'owner' })),
    ).resolves.toBe(true);
    expect(accessService.getPageDecision).not.toHaveBeenCalled();
  });

  it('denies a disabled page for the caller surface with a typed error', async () => {
    const { guard, accessService } = setup({
      pageKey: 'service.bookings',
      user: { id: 'owner', role: 'owner' },
      decision: {
        allowed: false,
        pageKey: 'service.bookings',
        sectionKey: 'service',
        reason: 'SECTION_DISABLED',
        hiddenBy: [{ type: 'section', key: 'service', label: 'Service' }],
      },
    });

    await expect(
      guard.canActivate(contextFor({ id: 'owner', role: 'owner' })),
    ).rejects.toMatchObject({
      response: {
        code: ACCESS_ERROR_CODES.PAGE_DISABLED,
        details: { pageKey: 'service.bookings' },
      },
    });
    expect(accessService.getPageDecision).toHaveBeenCalledWith(
      'business',
      'service.bookings',
    );
  });

  it('derives the customer surface from the caller role', async () => {
    const { guard, accessService } = setup({
      pageKey: 'main.my-bookings',
      user: { id: 'cust', role: 'customer' },
    });
    await guard.canActivate(contextFor({ id: 'cust', role: 'customer' }));
    expect(accessService.getPageDecision).toHaveBeenCalledWith(
      'customer',
      'main.my-bookings',
    );
  });

  it('fails closed with 503 when the access decision cannot be loaded', async () => {
    const { guard } = setup({
      pageKey: 'service.bookings',
      user: { id: 'owner', role: 'owner' },
      decisionError: new Error('db down'),
    });
    await expect(
      guard.canActivate(contextFor({ id: 'owner', role: 'owner' })),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('preserves ForbiddenException from the access service', async () => {
    const { guard } = setup({
      pageKey: 'service.bookings',
      user: { id: 'owner', role: 'owner' },
      decisionError: new ForbiddenException('nope'),
    });
    await expect(
      guard.canActivate(contextFor({ id: 'owner', role: 'owner' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
