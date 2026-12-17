import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import {
  ACCESS_ERROR_CODES,
  AccessChange,
  AdminAccessSnapshot,
  CATALOG_VERSION,
  ImpactResult,
  PageDecision,
  computeImpact,
  createStateLookup,
  getPageDecision,
  normalizeAccessChanges,
  stateRowId,
  surfaceForRole,
  validateAccessChanges,
} from '@mcommall/dashboard-access';
import {
  ApplyAccessChangesDto,
  PreviewAccessChangesDto,
} from '../dto/dashboard-access.dto';
import {
  DASHBOARD_ACCESS_NOTIFY_CHANNEL,
} from '../dashboard-access.constants';
import { DashboardAccessControl } from '../entities/dashboard-access-control.entity';
import { DashboardAccessStateEntity } from '../entities/dashboard-access-state.entity';
import { DashboardAccessAuditLog } from '../entities/dashboard-access-audit-log.entity';
import {
  CachedDashboardAccessSnapshot,
  DashboardAccessCacheService,
} from './dashboard-access.cache.service';

export interface DashboardAccessActor {
  id: string;
  email?: string | null;
  name?: string | null;
  role?: string | null;
}

const CATALOG_CHANGED_CODE = 'DASHBOARD_ACCESS_CATALOG_CHANGED';

@Injectable()
export class DashboardAccessService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(DashboardAccessCacheService)
    private readonly cache: DashboardAccessCacheService,
  ) {}

  async getMemberSnapshot(role: string | null | undefined) {
    const surface = surfaceForRole(role);
    if (!surface) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'DASHBOARD_SURFACE_UNSUPPORTED',
        message: 'This account does not use a customer or business dashboard.',
      });
    }
    const snapshot = await this.cache.getSnapshot();
    return {
      surface,
      version: snapshot.version,
      catalogVersion: CATALOG_VERSION,
      states: snapshot.states.filter((state) => state.surface === surface),
    };
  }

  async getPageDecision(
    surface: 'customer' | 'business',
    pageKey: string,
  ): Promise<PageDecision> {
    const snapshot = await this.cache.getSnapshot();
    return getPageDecision(
      surface,
      createStateLookup(snapshot.states),
      pageKey,
    );
  }

  async getAdminSnapshot(): Promise<AdminAccessSnapshot> {
    const snapshot = await this.cache.loadFresh();
    return this.toAdminSnapshot(snapshot);
  }

  async previewAccessChanges(dto: PreviewAccessChangesDto) {
    this.assertCatalogVersion(dto.catalogVersion);
    const changes = this.prepareChanges(dto.changes as AccessChange[]);
    const snapshot = await this.cache.loadFresh();
    const impact = computeImpact(snapshot.states, changes);
    return {
      version: snapshot.version,
      catalogVersion: CATALOG_VERSION,
      impact,
    };
  }

  async applyAccessChanges(
    dto: ApplyAccessChangesDto,
    actor: DashboardAccessActor,
  ): Promise<AdminAccessSnapshot & { impact: ImpactResult; changed: boolean }> {
    this.assertCatalogVersion(dto.catalogVersion);
    const changes = this.prepareChanges(dto.changes as AccessChange[]);
    const expectedVersion = dto.expectedVersion;

    const result = await this.dataSource.transaction(async (manager) => {
      const controlRows = await manager.query(
        `SELECT version FROM dashboard_access_control WHERE id = 1 FOR UPDATE`,
      );
      if (!controlRows.length) {
        throw new ServiceUnavailableException({
          statusCode: 503,
          code: ACCESS_ERROR_CODES.UNAVAILABLE,
          message: 'Dashboard access control is not initialised.',
        });
      }
      const currentVersion = Number(controlRows[0].version);
      if (currentVersion !== expectedVersion) {
        throw new ConflictException({
          statusCode: 409,
          code: ACCESS_ERROR_CODES.CONFLICT,
          message:
            'Dashboard access was changed by another admin. Reload the latest settings and review your changes.',
          details: { currentVersion },
        });
      }

      const currentSnapshot = await this.readSnapshot(manager);
      const impact = computeImpact(currentSnapshot.states, changes);
      if (impact.rawChanges.length === 0) {
        return { changed: false, impact };
      }

      const now = new Date();
      const stateRepo = manager.getRepository(DashboardAccessStateEntity);
      const entities = impact.rawChanges.map((change) =>
        stateRepo.create({
          surface: change.surface,
          type: change.type,
          key: change.key,
          enabled: change.enabled,
          updatedBy: actor.id ?? null,
          updatedAt: now,
        }),
      );
      await stateRepo.save(entities, { chunk: 100 });

      const newVersion = currentVersion + 1;
      await manager.query(
        `UPDATE dashboard_access_control
         SET version = $1, updated_by = $2, updated_by_name = $3,
             updated_by_email = $4, updated_at = $5
         WHERE id = 1`,
        [
          newVersion,
          actor.id ?? null,
          actor.name ?? null,
          actor.email ?? null,
          now,
        ],
      );

      const auditRepo = manager.getRepository(DashboardAccessAuditLog);
      await auditRepo.save(
        auditRepo.create({
          version: newVersion,
          actorId: actor.id ?? null,
          actorName: actor.name ?? null,
          actorEmail: actor.email ?? null,
          catalogVersion: CATALOG_VERSION,
          changes: impact.rawChanges,
          summary: impact,
        }),
      );

      // Delivered on commit, waking other API instances to drop their cached
      // snapshot. Safe if no listener is connected.
      await manager.query(`SELECT pg_notify($1, $2)`, [
        DASHBOARD_ACCESS_NOTIFY_CHANNEL,
        String(newVersion),
      ]);

      return { changed: true, impact };
    });

    this.cache.invalidate();
    const fresh = await this.cache.loadFresh();
    return {
      ...this.toAdminSnapshot(fresh),
      impact: result.impact,
      changed: result.changed,
    };
  }

  async getAudit(limit = 20, before?: number) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const repo = this.dataSource.getRepository(DashboardAccessAuditLog);
    const qb = repo
      .createQueryBuilder('audit')
      .orderBy('audit.version', 'DESC')
      .take(safeLimit + 1);
    if (typeof before === 'number') {
      qb.where('audit.version < :before', { before });
    }
    const rows = await qb.getMany();
    const hasMore = rows.length > safeLimit;
    const items = rows.slice(0, safeLimit).map((row) => ({
      id: row.id,
      version: row.version,
      actorId: row.actorId,
      actorName: row.actorName,
      actorEmail: row.actorEmail,
      catalogVersion: row.catalogVersion,
      changes: row.changes,
      summary: row.summary,
      createdAt: row.createdAt,
    }));
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1].version : null,
    };
  }

  private toAdminSnapshot(
    snapshot: CachedDashboardAccessSnapshot,
  ): AdminAccessSnapshot {
    return {
      version: snapshot.version,
      catalogVersion: CATALOG_VERSION,
      updatedAt: snapshot.updatedAt ? snapshot.updatedAt.toISOString() : null,
      updatedBy: snapshot.updatedBy,
      states: snapshot.states,
    };
  }

  private assertCatalogVersion(catalogVersion?: string | null): void {
    if (catalogVersion && catalogVersion !== CATALOG_VERSION) {
      throw new ConflictException({
        statusCode: 409,
        code: CATALOG_CHANGED_CODE,
        message:
          'The dashboard catalogue has been updated since this page loaded. Reload the admin page and try again.',
        details: { currentCatalogVersion: CATALOG_VERSION },
      });
    }
  }

  private prepareChanges(changes: AccessChange[]): AccessChange[] {
    const seen = new Set<string>();
    for (const change of changes) {
      const id = stateRowId(change.surface, change.type, change.key);
      if (seen.has(id)) {
        throw new BadRequestException({
          statusCode: 400,
          code: ACCESS_ERROR_CODES.VALIDATION,
          message: `Duplicate change for ${change.surface}/${change.type}/${change.key}.`,
        });
      }
      seen.add(id);
    }

    const normalized = normalizeAccessChanges(changes);
    const issues = validateAccessChanges(normalized);
    if (issues.length > 0) {
      throw new BadRequestException({
        statusCode: 400,
        code: ACCESS_ERROR_CODES.VALIDATION,
        message: issues[0].message,
        details: { issues },
      });
    }
    return normalized;
  }

  private async readSnapshot(
    manager: EntityManager,
  ): Promise<CachedDashboardAccessSnapshot> {
    const control = await manager
      .getRepository(DashboardAccessControl)
      .findOne({ where: { id: 1 } });
    const rows = await manager
      .getRepository(DashboardAccessStateEntity)
      .find();
    return {
      version: control?.version ?? 0,
      updatedAt: control?.updatedAt ?? null,
      updatedBy: control?.updatedBy
        ? {
            id: control.updatedBy,
            name: control.updatedByName,
            email: control.updatedByEmail,
          }
        : null,
      states: rows.map((row) => ({
        surface: row.surface as AccessChange['surface'],
        type: row.type as AccessChange['type'],
        key: row.key,
        enabled: row.enabled,
      })),
    };
  }
}

