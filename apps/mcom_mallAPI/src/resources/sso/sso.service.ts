import {
  Injectable,
  Logger,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { createTokenInterface } from '../../common/types/auth.interface';
import { Membership } from '../membership/entities/membership.entity';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { McomCentralService } from './mcom-central.service';
import { encryptToken } from './token-crypto';
import {
  buildNewUserIdentity,
  syncCentralIdentity,
  tokenPredatesCentralDeletion,
} from './central-profile-sync';
import { Business } from '../listings/entities/listing.entity';
import { hierarchyToBusinessGeoPatch } from '../geography/business-geography.service';
import { AccessPassEntitlementService } from '../access-passes/services/access-pass-entitlement.service';
import { AccessPassGrant } from '../access-passes/entities/access-pass-grant.entity';
import { AccessPassSource } from '../access-passes/enums/access-pass.enums';
import { CentralAccessPassSyncService } from '../access-passes/central/central-access-pass-sync.service';

@Injectable()
export class SsoService {
  private readonly logger = new Logger(SsoService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly userService: UsersService,
    private readonly dataSource: DataSource,
    private readonly mcomCentralService: McomCentralService,
    private readonly accessPassEntitlementService: AccessPassEntitlementService,
    private readonly centralAccessPassSync: CentralAccessPassSyncService,
  ) {}

  getMcomSolutionsFrontendUrl(): string {
    return process.env.MCOM_SOLUTIONS_FRONTEND_URL || 'http://localhost:3000';
  }

  getMcomSolutionsBackendUrl(): string {
    return process.env.MCOM_SOLUTIONS_BACKEND_URL || 'http://localhost:3010';
  }

  getMallFrontendUrl(): string {
    return process.env.MALL_FRONTEND_URL || 'http://localhost:3003';
  }

  getClientId(): string {
    return (
      process.env.SSO_CLIENT_ID || process.env.MCOM_CLIENT_ID || 'mcom-mall'
    );
  }

  private getClientSecret(): string {
    return (
      process.env.SSO_CLIENT_SECRET ||
      process.env.MCOM_CLIENT_SECRET ||
      'mall_secret_123'
    );
  }

  private getBasicAuthHeader(): string {
    const credentials = Buffer.from(
      `${this.getClientId()}:${this.getClientSecret()}`,
    ).toString('base64');
    return `Basic ${credentials}`;
  }

  generateState(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  getAuthorizeUrl(state: string): string {
    const baseUrl = this.getMcomSolutionsFrontendUrl();
    const clientId = this.getClientId();
    const redirectUri = `${this.getMallFrontendUrl()}/auth/callback`;

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      state,
    });

    return `${baseUrl}/api/v1/auth/sso/authorize?${params.toString()}`;
  }

  async exchangeCode(code: string, redirectUri?: string) {
    const baseUrl = this.getMcomSolutionsBackendUrl();
    const uri = redirectUri || `${this.getMallFrontendUrl()}/auth/callback`;

    const response = await fetch(`${baseUrl}/api/v1/auth/sso/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getBasicAuthHeader(),
      },
      body: JSON.stringify({
        code,
        client_id: this.getClientId(),
        redirect_uri: uri,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      this.logger.error(`Token exchange failed: ${response.status}`, errorBody);
      throw new UnauthorizedException(
        errorBody.error || 'SSO token exchange failed',
      );
    }

    const data = await response.json().catch(() => null);
    if (!data) {
      throw new UnauthorizedException(
        'Invalid response from MCOM Solutions token endpoint',
      );
    }
    return data;
  }

  async refreshSsoToken(refreshToken: string) {
    const baseUrl = this.getMcomSolutionsBackendUrl();

    const response = await fetch(`${baseUrl}/api/v1/auth/sso/token/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      this.logger.error(
        `SSO token refresh failed: ${response.status}`,
        errorBody,
      );
      throw new UnauthorizedException(
        errorBody.error || 'SSO token refresh failed',
      );
    }

    return response.json();
  }

  async getSsoUserInfo(accessToken: string) {
    const baseUrl = this.getMcomSolutionsBackendUrl();

    const response = await fetch(`${baseUrl}/api/v1/auth/sso/userinfo`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      this.logger.error(
        `SSO userinfo fetch failed: ${response.status}`,
        errorBody,
      );
      throw new UnauthorizedException(
        errorBody.error || 'Failed to fetch SSO user info',
      );
    }

    return response.json();
  }

  async logoutSso(accessToken: string) {
    const baseUrl = this.getMcomSolutionsBackendUrl();

    const response = await fetch(`${baseUrl}/api/v1/auth/sso/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ access_token: accessToken }),
    });

    if (!response.ok) {
      this.logger.warn(`SSO logout returned ${response.status} (non-fatal)`);
    }

    return { success: true };
  }

  async handleCallback(code: string, state: string, cookieState: string) {
    if (!state || !cookieState || state !== cookieState) {
      throw new UnauthorizedException('CSRF State mismatch');
    }

    const tokenData = await this.exchangeCode(code);
    return this.processSsoUser(tokenData);
  }

  async handleCallbackFromCode(code: string, redirectUri?: string) {
    const tokenData = await this.exchangeCode(code, redirectUri);
    return this.processSsoUser(tokenData);
  }

  private async processSsoUser(tokenData: any) {
    const centralUser = tokenData.user;

    if (!centralUser || !centralUser.email) {
      throw new UnauthorizedException(
        'Invalid user data received from MCOM Solutions',
      );
    }

    const centralUserId = centralUser.sub || centralUser.id;

    if (!centralUserId) {
      throw new UnauthorizedException(
        'MCOM Solutions user ID not found in token response',
      );
    }

    // --- Entitlement Resolution Rules Engine (Standard Protocol Version: 2026-10-01) ---
    const isOwnerRole =
      centralUser.role?.toLowerCase() === 'owner' ||
      centralUser.role?.toLowerCase() === 'business';

    let resolvedEntitlement =
      tokenData.entitlement || centralUser.businessProfile?.entitlement || null;

    let userPackages: {
      tierId: string | null;
      isActive: boolean;
      packages: any[];
      reason?: string;
      upgradeUrl?: string;
    } | null = null;

    if (isOwnerRole) {
      if (!resolvedEntitlement && centralUserId) {
        // Fallback: real-time introspection via GET /api/v1/auth/sso/entitlement
        try {
          resolvedEntitlement =
            await this.mcomCentralService.getIntrospectedEntitlement(
              centralUserId,
              tokenData.accessToken,
            );
        } catch (err) {
          this.logger.warn(
            `Could not introspect entitlement for user ${centralUserId}: ${err instanceof Error ? err.message : err}`,
          );
        }
      }

      // Check if user has an active direct plan or access pass on MCOM Mall.
      // A central-sourced pass is deliberately excluded: it must not override
      // a fresh Central denial.
      let hasLocalActivePlan = false;
      let localActiveMembership: any = null;
      let localActivePass: AccessPassGrant | null = null;

      try {
        const existingLocalUser = await this.userRepository.findOne({
          select: ['id', 'email', 'centralUserId'],
          where: [
            { email: centralUser.email },
            ...(centralUserId ? [{ centralUserId }] : []),
          ],
        });

        if (existingLocalUser) {
          const membershipRepo = this.dataSource.getRepository(Membership);
          const activeMem = await membershipRepo.findOne({
            where: { user: { id: existingLocalUser.id }, isActive: true },
          });

          if (
            activeMem &&
            activeMem.isActive &&
            (!activeMem.expiresAt ||
              new Date(activeMem.expiresAt).getTime() > Date.now())
          ) {
            hasLocalActivePlan = true;
            localActiveMembership = activeMem;
          }

          if (!hasLocalActivePlan) {
            const passes =
              await this.accessPassEntitlementService.getActivePasses(
                existingLocalUser.id,
              );
            const localPass = passes.find(
              (pass) => pass.source !== AccessPassSource.CENTRAL,
            );
            if (localPass) {
              hasLocalActivePlan = true;
              localActivePass = localPass;
            }
          }
        }
      } catch (err) {
        this.logger.warn(
          `Could not check local MCOM Mall plan: ${err instanceof Error ? err.message : err}`,
        );
      }

      if (hasLocalActivePlan) {
        this.logger.log(
          `User ${centralUser.email} has active local MCOM Mall access ` +
            `(${
              localActiveMembership
                ? localActiveMembership.planVariantId ||
                  localActiveMembership.planType ||
                  'membership'
                : localActivePass?.planName || 'access-pass'
            }), granting access.`,
        );

        if (!resolvedEntitlement || !resolvedEntitlement.access?.hasAccess) {
          resolvedEntitlement = this.buildLocalDirectEntitlement({
            membership: localActiveMembership,
            pass: localActivePass,
          });
        }
      } else if (resolvedEntitlement && resolvedEntitlement.access) {
        if (!resolvedEntitlement.access.hasAccess) {
          const reason =
            resolvedEntitlement.access.reason || 'NO_ACTIVE_ENTITLEMENT';
          const upgradeUrl =
            resolvedEntitlement.access.upgradeUrl ||
            `${this.getMcomSolutionsFrontendUrl()}/dashboard/memberships`;

          this.logger.warn(
            `Access denied for user ${centralUserId}: reason=${reason}, upgradeUrl=${upgradeUrl}`,
          );

          throw new ForbiddenException({
            message: 'subscription_required',
            reason,
            upgradeUrl,
          });
        }
      } else {
        // Fallback: query packages from MCOM Solutions if no entitlement was returned.
        // Pass the Solutions access token so the authenticated real-time
        // entitlement endpoint is used instead of the service-HMAC path.
        try {
          userPackages = await this.mcomCentralService.getUserPackages(
            centralUserId,
            tokenData.accessToken,
          );
        } catch (err) {
          this.logger.warn(
            `Could not verify legacy subscription for user ${centralUserId}: ${err instanceof Error ? err.message : err}`,
          );
        }

        if (userPackages && !userPackages.isActive) {
          throw new ForbiddenException({
            message: 'subscription_required',
            reason: userPackages.reason || 'NO_ACTIVE_ENTITLEMENT',
            upgradeUrl:
              userPackages.upgradeUrl ||
              `${this.getMcomSolutionsFrontendUrl()}/dashboard/memberships`,
          });
        }
      }
    }
    // --- End entitlement resolution ---

    // Resolve the local account by Central ID first, then by email (case
    // insensitive). Provisioning is idempotent so concurrent SSO callbacks
    // cannot violate the users.email unique constraint.
    const identity = buildNewUserIdentity(centralUser);

    let localUser = await this.userService.findOrCreateFromCentralIdentity({
      email: centralUser.email,
      centralUserId,
      firstName: identity.firstName,
      lastName: identity.lastName,
      phoneNumber: identity.phoneNumber,
      role: identity.role,
    });

    // A Central `profile.deleted` account must not sign in again with a stale
    // token. A token issued after the deletion can only exist because an admin
    // restored the account, so allow the identity sync to reactivate it (this
    // also covers a restore webhook that has not arrived yet).
    if (localUser.centralDeletedAt) {
      const decoded = tokenData?.accessToken
        ? (this.jwtService.decode(tokenData.accessToken) as any)
        : null;
      if (
        tokenPredatesCentralDeletion(localUser.centralDeletedAt, decoded?.iat)
      ) {
        throw new UnauthorizedException('This account has been deleted.');
      }
    } else if (localUser.isActive === false) {
      throw new UnauthorizedException('This account has been deleted.');
    }

    // MCOM Central is the identity source of truth. Diff and refresh every
    // local field (person, contact, business profile, storefront) on login.
    const synced = await syncCentralIdentity({
      userRepository: this.userRepository,
      dataSource: this.dataSource,
      localUser,
      centralUser,
      logger: this.logger,
    });
    localUser = synced.user;

    // ── MCOM Central access-pass reconciliation ─────────────────────────
    // Central's token exchange carries every platform package. Project the
    // Mall access-pass packages into the local grant ledger so quotas, nav and
    // the pass page work exactly like a locally purchased pass.
    let syncedAccessPasses: any[] = [];
    if (isOwnerRole) {
      let centralPackages: any[] | null = Array.isArray(centralUser.packages)
        ? centralUser.packages
        : Array.isArray(centralUser.businessProfile?.packages)
          ? centralUser.businessProfile.packages
          : null;

      if (!centralPackages && tokenData.accessToken) {
        try {
          const snapshot = await this.mcomCentralService.getEntitlementSnapshot(
            centralUserId,
            tokenData.accessToken,
          );
          if (Array.isArray(snapshot?.packages)) {
            centralPackages = snapshot.packages;
          }
          if (!resolvedEntitlement && snapshot?.entitlement) {
            resolvedEntitlement = snapshot.entitlement;
          }
        } catch (err) {
          this.logger.warn(
            `Could not load Central packages for ${centralUserId}: ${
              err instanceof Error ? err.message : err
            }`,
          );
        }
      }

      if (centralPackages) {
        try {
          const syncResult =
            await this.centralAccessPassSync.reconcileFromLogin({
              localUserId: localUser.id,
              centralUserId,
              entitlement: resolvedEntitlement,
              packages: centralPackages,
            });
          syncedAccessPasses = syncResult.applied;
        } catch (err) {
          this.logger.warn(
            `Central access-pass sync failed for ${centralUserId}: ${
              err instanceof Error ? err.message : err
            }`,
          );
        }
      }
    }

    // Mirror Central's canonical City → Borough → High Street → Local Mall
    // assignment onto the business. This is one lookup per login and is
    // best-effort: a Central hiccup must never block sign-in.
    const geographyIsFresh =
      synced.business?.geoResolvedAt &&
      Date.now() - new Date(synced.business.geoResolvedAt).getTime() <
        15 * 60 * 1000 &&
      Boolean(
        synced.business.geoCityId ||
        synced.business.geoBoroughId ||
        synced.business.geoHighStreetId ||
        synced.business.geoLocalMallId,
      );

    if (synced.business && !geographyIsFresh) {
      try {
        const centralBusiness = centralUser.businessProfile || {};
        const centralPostcode =
          centralUser.postcode || centralBusiness.postcode || null;
        const hierarchy = await Promise.race([
          this.mcomCentralService.getLocalMallOrResolvePostcode({
            userId: centralUserId,
            postcode: centralPostcode,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
        ]);
        if (hierarchy) {
          await this.dataSource
            .getRepository(Business)
            .update(synced.business.id, hierarchyToBusinessGeoPatch(hierarchy));
        }
      } catch (error) {
        this.logger.warn(
          `Could not sync business geography for ${centralUserId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    // Store the Solutions SSO refresh token (encrypted at rest) so the mall
    // can proxy user-scoped Solutions calls (embedded wallet card top-ups).
    // Skipped when TOKEN_ENCRYPTION_KEY is unconfigured — debits unaffected.
    if (typeof tokenData.refreshToken === 'string' && tokenData.refreshToken) {
      const encrypted = encryptToken(tokenData.refreshToken);
      if (encrypted && localUser.centralRefreshToken !== encrypted) {
        localUser.centralRefreshToken = encrypted;
        await this.userRepository.update(localUser.id, {
          centralRefreshToken: encrypted,
        });
      } else if (!encrypted) {
        this.logger.warn(
          'TOKEN_ENCRYPTION_KEY is not configured — Solutions refresh token not stored; embedded card top-up unavailable.',
        );
      }
    }

    const tokenPayload: createTokenInterface = {
      sub: localUser.id,
      role: localUser.role,
      email: localUser.email,
      name: `${localUser.firstName} ${localUser.lastName}`,
      userId: localUser.id,
      centralUserId: centralUserId,
    };

    const tokens = this.createToken(tokenPayload);

    const isTrial =
      resolvedEntitlement?.access?.accessType === 'TRIAL_PROGRAMME';
    const planId =
      resolvedEntitlement?.plan?.planId || userPackages?.tierId || null;
    const planName = resolvedEntitlement?.plan?.planName || null;
    const quotas = resolvedEntitlement?.plan?.quotas || {};
    const tasks = resolvedEntitlement?.trialContext?.programmeTasks || [];
    const accessType =
      resolvedEntitlement?.access?.accessType ||
      (userPackages?.isActive ? 'DIRECT_PACKAGE' : 'NONE');

    return {
      ...tokens,
      userId: localUser.id,
      name: `${localUser.firstName} ${localUser.lastName}`,
      role: localUser.role,
      email: localUser.email,
      packageInfo: planId ? { planType: planId } : null,
      entitlement: resolvedEntitlement,
      accessType,
      isTrial,
      planId,
      planName,
      quotas,
      tasks,
      accessPasses: syncedAccessPasses,
    };
  }

  /**
   * Builds a direct-package entitlement for a Mall-purchased membership or
   * access pass when Central has no record of the local entitlement. This
   * preserves the existing local-first behaviour while keeping Central as the
   * decision source for Central-issued access.
   */
  private buildLocalDirectEntitlement(input: {
    membership?: any;
    pass?: AccessPassGrant | null;
  }): any {
    const { membership, pass } = input;
    const configuration = (pass?.configuration ?? {}) as Record<string, any>;

    return {
      version: '2026-10-01',
      targetPlatform: {
        clientId: this.getClientId(),
        platformSlug: 'mall',
        name: 'MCOM Mall',
      },
      access: {
        hasAccess: true,
        accessType: 'DIRECT_PACKAGE',
        upgradeUrl: `${this.getMcomSolutionsFrontendUrl()}/dashboard/memberships`,
      },
      plan: membership
        ? {
            planId:
              membership.planVariantId || membership.planType || 'mall-direct',
            planName: 'MCOM Mall Direct Plan',
            source: 'direct',
            status: 'active',
            billingCycle: membership.planType || null,
            expiresAt: membership.expiresAt
              ? new Date(membership.expiresAt).toISOString()
              : null,
            quotas: {},
            limits: {},
            features: [],
          }
        : {
            planId: pass?.externalPlanId || pass?.planId || 'mall-access-pass',
            planName: pass?.planName || 'MCOM Mall Access Pass',
            source: 'direct',
            status: 'active',
            billingCycle: null,
            expiresAt: pass?.expiresAt
              ? new Date(pass.expiresAt).toISOString()
              : null,
            quotas: configuration.quotas ?? {},
            limits: configuration.featureFlags ?? {},
            features: pass?.features ?? [],
          },
      membershipContext: {
        membershipPlanName: null,
        membershipLevel: membership ? 'Direct' : 'Access Pass',
        membershipStatus: 'active',
        isIncludedInMembership: false,
      },
      trialContext: {
        isInTrial: false,
        hasPaidVerificationFee: false,
        trialExpiresAt: null,
        daysRemaining: 0,
        programmeTasks: [],
      },
    };
  }

  private createToken(payload: createTokenInterface) {
    const accessJti = uuidv4();
    const refreshJti = uuidv4();

    const accessToken = this.jwtService.sign(
      { ...payload, jti: accessJti },
      { expiresIn: '30m' as any },
    );
    const refreshToken = this.jwtService.sign(
      { ...payload, jti: refreshJti },
      { expiresIn: '7d' as any },
    );
    return { accessToken, refreshToken };
  }
}
