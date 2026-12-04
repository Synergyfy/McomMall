import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RawRecord } from './takedeals.mapper';

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH';
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
}

/** TakeDeals paginates with `count` / `next` / `previous` / `results`. */
interface ListResponse {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: RawRecord[];
}

@Injectable()
export class TakedealsClient {
  private readonly logger = new Logger(TakedealsClient.name);

  get baseUrl(): string {
    return (
      process.env.TAKEDEALS_API_BASE ||
      'https://app.takedeals.com/public_api/v1'
    ).replace(/\/$/, '');
  }

  get accountKey(): string | undefined {
    return process.env.TAKEDEALS_ACCOUNT_API_KEY;
  }

  get sourceId(): string | undefined {
    return process.env.TAKEDEALS_SOURCE_ID;
  }

  get isConfigured(): boolean {
    return Boolean(this.accountKey);
  }

  get hasSourceId(): boolean {
    return Boolean(this.sourceId);
  }

  async listMerchants(
    query: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<ListResponse> {
    return this.request<ListResponse>('/merchants', { query });
  }

  async listCoupons(
    query: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<ListResponse> {
    return this.request<ListResponse>('/coupons', { query });
  }

  async listActions(
    query: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<ListResponse> {
    return this.request<ListResponse>('/actions', { query });
  }

  async listCouponCategories(
    query: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<ListResponse> {
    return this.request<ListResponse>('/coupon_categories', { query });
  }

  async listValueCategories(): Promise<RawRecord[]> {
    return this.request<RawRecord[]>('/value_categories', {});
  }

  async resolveLink(body: {
    targetUrl: string;
    subId?: string;
    sourceId?: string;
  }): Promise<RawRecord> {
    return this.request<RawRecord>('/resolve_link', {
      method: 'POST',
      body: {
        source_id: body.sourceId || this.sourceId,
        target_url: body.targetUrl,
        subid1: body.subId ?? '',
        subid2: '',
        subid3: '',
      },
    });
  }

  private async fetchAll(
    type: 'merchants' | 'coupons' | 'actions',
    query: Record<string, string | number | boolean | undefined | null> = {},
    maxPages = 100,
  ): Promise<RawRecord[]> {
    const rows: RawRecord[] = [];
    const limit = Number(query.limit ?? 100);
    let offset = 0;

    for (let page = 0; page < maxPages; page += 1) {
      const list =
        type === 'merchants'
          ? this.listMerchants
          : type === 'coupons'
            ? this.listCoupons
            : this.listActions;
      const response = await list.call(this, { ...query, offset, limit });
      const results = response.results ?? [];
      rows.push(...results);

      const total = response.count;
      if (!results.length) break;
      if (typeof total === 'number' && rows.length >= total) break;
      if (response.next === null) break;
      offset += results.length;
    }

    return rows;
  }

  /** Fetch every page of a catalog endpoint, following `next`. */
  async fetchAllMerchants(
    query: Record<string, string | number | boolean | undefined | null> = {},
    maxPages = 100,
  ): Promise<RawRecord[]> {
    return this.fetchAll('merchants', query, maxPages);
  }

  async fetchAllCoupons(
    query: Record<string, string | number | boolean | undefined | null> = {},
    maxPages = 100,
  ): Promise<RawRecord[]> {
    return this.fetchAll('coupons', query, maxPages);
  }

  async fetchAllActions(
    query: Record<string, string | number | boolean | undefined | null> = {},
    maxPages = 100,
  ): Promise<RawRecord[]> {
    return this.fetchAll('actions', query, maxPages);
  }

  private async request<T>(path: string, options: RequestOptions): Promise<T> {
    const key = this.accountKey;
    if (!key) {
      throw new ServiceUnavailableException(
        'TakeDeals account API key is not configured.',
      );
    }

    const url = new URL(`${this.baseUrl}${path}`);
    for (const [name, value] of Object.entries(options.query ?? {})) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(name, String(value));
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);

    try {
      const response = await fetch(url.toString(), {
        method: options.method ?? 'GET',
        headers: {
          Authorization: key,
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const text = await response.text();
      if (!response.ok) {
        this.logger.warn(
          `TakeDeals ${options.method ?? 'GET'} ${path} failed with ${response.status}`,
        );
        throw new BadGatewayException(
          `TakeDeals request failed with status ${response.status}${
            response.status === 401 || response.status === 403
              ? ' (check the API token and source access)'
              : ''
          }.`,
        );
      }

      if (!text) return {} as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new BadGatewayException(
          'TakeDeals returned a non-JSON response.',
        );
      }
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      if (error instanceof ServiceUnavailableException) throw error;
      const message =
        error instanceof Error && error.name === 'AbortError'
          ? 'TakeDeals request timed out.'
          : 'TakeDeals request failed.';
      this.logger.error(
        `TakeDeals ${options.method ?? 'GET'} ${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new BadGatewayException(message);
    } finally {
      clearTimeout(timeout);
    }
  }
}
