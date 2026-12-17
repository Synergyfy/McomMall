import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Client } from 'pg';
import {
  AccessState,
  EntityType,
  Surface,
} from '@mcommall/dashboard-access';
import { DASHBOARD_ACCESS_NOTIFY_CHANNEL } from '../dashboard-access.constants';
import { DashboardAccessControl } from '../entities/dashboard-access-control.entity';
import { DashboardAccessStateEntity } from '../entities/dashboard-access-state.entity';

export interface CachedDashboardAccessSnapshot {
  version: number;
  updatedAt: Date | null;
  updatedBy: {
    id: string;
    name: string | null;
    email: string | null;
  } | null;
  states: AccessState[];
}

/**
 * Compute-friendly access snapshot cache.
 *
 * - Guards and member endpoints resolve against an in-memory snapshot: no DB
 *   round-trip per request.
 * - Local saves invalidate immediately; other API instances are notified via
 *   Postgres LISTEN/NOTIFY so they reload on their next request.
 * - A bounded TTL is the fallback when LISTEN is unavailable/serverless. DB
 *   errors are never cached and callers fail closed.
 */
@Injectable()
export class DashboardAccessCacheService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DashboardAccessCacheService.name);
  private snapshot: CachedDashboardAccessSnapshot | null = null;
  private expiresAt = 0;
  private inflight: Promise<CachedDashboardAccessSnapshot> | null = null;
  private listener: Client | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private warnedListenerFailure = false;

  private readonly ttlMs = (() => {
    const parsed = Number(process.env.DASHBOARD_ACCESS_CACHE_TTL_MS);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 15_000;
  })();

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit(): void {
    const disabled =
      process.env.DASHBOARD_ACCESS_PG_LISTEN === 'false' ||
      Boolean(process.env.VERCEL);
    if (disabled) return;
    void this.startListener();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.listener) {
      const client = this.listener;
      this.listener = null;
      try {
        await client.end();
      } catch {
        // best-effort shutdown
      }
    }
  }

  invalidate(): void {
    this.snapshot = null;
    this.expiresAt = 0;
  }

  prime(snapshot: CachedDashboardAccessSnapshot): void {
    this.snapshot = snapshot;
    this.expiresAt = Date.now() + this.ttlMs;
  }

  async getSnapshot(): Promise<CachedDashboardAccessSnapshot> {
    if (this.snapshot && Date.now() < this.expiresAt) {
      return this.snapshot;
    }
    if (this.inflight) return this.inflight;

    this.inflight = this.loadFromDb()
      .then((snapshot) => {
        this.prime(snapshot);
        return snapshot;
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  /** Used by the admin editor so it always reads committed state. */
  async loadFresh(): Promise<CachedDashboardAccessSnapshot> {
    const snapshot = await this.loadFromDb();
    this.prime(snapshot);
    return snapshot;
  }

  private async loadFromDb(): Promise<CachedDashboardAccessSnapshot> {
    // Read control + states from one repeatable snapshot so a save committing
    // concurrently can never produce a mismatched (version, states) pair.
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const [control, rows] = await Promise.all([
        manager
          .getRepository(DashboardAccessControl)
          .findOne({ where: { id: 1 } }),
        manager.getRepository(DashboardAccessStateEntity).find(),
      ]);

      const states: AccessState[] = rows.map((row) => ({
        surface: row.surface as Surface,
        type: row.type as EntityType,
        key: row.key,
        enabled: row.enabled,
      }));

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
        states,
      };
    });
  }

  private buildListenerClient(): Client {
    const options = this.dataSource.options as any;
    return new Client({
      host: options.host,
      port: options.port,
      user: options.username,
      password: options.password,
      database: options.database,
      ssl: options.ssl,
      connectionTimeoutMillis: 5_000,
      keepAlive: true,
    });
  }

  private async startListener(): Promise<void> {
    if (this.stopped || this.listener) return;
    const client = this.buildListenerClient();
    let failed = false;

    client.on('notification', (message) => {
      if (message.channel === DASHBOARD_ACCESS_NOTIFY_CHANNEL) {
        this.invalidate();
      }
    });
    client.on('error', (error) => {
      failed = true;
      if (this.listener === client) this.listener = null;
      if (!this.stopped) {
        this.warnListenerOnce(error);
        this.scheduleReconnect();
      }
    });

    try {
      await client.connect();
      if (this.stopped) {
        await client.end().catch(() => undefined);
        return;
      }
      await client.query(`LISTEN ${DASHBOARD_ACCESS_NOTIFY_CHANNEL}`);
      this.listener = client;
    } catch (error) {
      await client.end().catch(() => undefined);
      if (!failed) {
        this.warnListenerOnce(error);
        this.scheduleReconnect();
      }
    }
  }

  private warnListenerOnce(error: unknown): void {
    if (this.warnedListenerFailure) return;
    this.warnedListenerFailure = true;
    this.logger.warn(
      `Dashboard access LISTEN unavailable; using ${this.ttlMs}ms TTL fallback: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.startListener();
    }, 5_000);
    this.reconnectTimer.unref?.();
  }
}
