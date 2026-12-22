import type { ResolvedConfig } from './config';
import type {
  ContentResponse,
  HeadlessEnvelope,
  RoutesResponse,
  SearchResponse,
  SiteResponse
} from './types';

export class HeadlessApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly path: string) {
    super(message);
    this.name = 'HeadlessApiError';
  }
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const responseCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 500;

export function clearHeadlessCache(): void {
  responseCache.clear();
}

function normalizeEnvelope<T>(payload: unknown, path: string, status: number): T {
  if (payload === null || typeof payload !== 'object') {
    if (status === 404) throw new HeadlessApiError(404, 'Not found', path);
    return payload as T;
  }
  const envelope = payload as HeadlessEnvelope<T>;
  const hasCode = typeof envelope.code === 'number';
  const hasData = Object.prototype.hasOwnProperty.call(envelope, 'data');
  if (hasCode && envelope.code !== 0 && envelope.code !== 200) {
    const mappedStatus = status === 404 || envelope.code === 404 ? 404 : 502;
    throw new HeadlessApiError(mappedStatus, String(envelope.msg || `Headless API error ${envelope.code}`), path);
  }
  if (hasData) return envelope.data as T;
  return payload as T;
}

export class HeadlessClient {
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly config: ResolvedConfig,
    fetchImpl?: typeof fetch
  ) {
    // Workers' global fetch must be invoked with globalThis as receiver.
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  private buildUrl(path: string, params: Record<string, string | number | undefined>): string {
    const url = new URL(`${this.config.apiOrigin}/api/headless/v1${path}`);
    url.searchParams.set('site', this.config.site);
    if (this.config.host) url.searchParams.set('host', this.config.host);
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  async get<T>(
    path: string,
    params: Record<string, string | number | undefined> = {},
    options: { bypassCache?: boolean; headers?: Record<string, string>; authToken?: string } = {}
  ): Promise<T> {
    const url = this.buildUrl(path, params);
    const headers: Record<string, string> = { accept: 'application/json', ...(options.headers || {}) };
    if (options.authToken) headers.authorization = `Bearer ${options.authToken}`;
    const cacheable = !options.authToken && !options.headers;
    const ttl = this.config.cacheTtlMs;
    const cached = responseCache.get(url);
    const now = Date.now();
    if (!options.bypassCache && cacheable && ttl > 0 && cached && cached.expiresAt > now) {
      return cached.value as T;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers,
        signal: controller.signal
      });
      const text = await response.text();
      let payload: unknown = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          if (!response.ok) throw new HeadlessApiError(response.status, 'Invalid JSON from headless API', path);
          throw new HeadlessApiError(502, 'Invalid JSON from headless API', path);
        }
      }
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'msg' in payload
            ? String((payload as { msg?: unknown }).msg ?? `HTTP ${response.status}`)
            : `HTTP ${response.status}`;
        const status = response.status === 401 || response.status === 403 || response.status === 404 ? response.status : 502;
        throw new HeadlessApiError(status, message, path);
      }
      const value = normalizeEnvelope<T>(payload, path, response.status);
      if (ttl > 0 && !options.bypassCache && cacheable) {
        if (responseCache.size >= MAX_CACHE_ENTRIES) {
          const firstKey = responseCache.keys().next().value;
          if (typeof firstKey === 'string') responseCache.delete(firstKey);
        }
        responseCache.set(url, { expiresAt: now + ttl, value });
      }
      return value;
    } catch (error) {
      if (!options.bypassCache && cacheable && cached) return cached.value as T;
      if (error instanceof HeadlessApiError) throw error;
      const message = error instanceof Error ? error.message : 'Headless API request failed';
      throw new HeadlessApiError(502, message, path);
    } finally {
      clearTimeout(timer);
    }
  }

  async post<T>(
    path: string,
    body: unknown,
    options: { headers?: Record<string, string>; authToken?: string } = {}
  ): Promise<T> {
    const url = this.buildUrl(path, {});
    const headers: Record<string, string> = {
      accept: 'application/json',
      'content-type': 'application/json',
      ...(options.headers || {})
    };
    if (options.authToken) headers.authorization = `Bearer ${options.authToken}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await this.fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body ?? {}),
        signal: controller.signal
      });
      const text = await response.text();
      let payload: unknown = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          throw new HeadlessApiError(response.ok ? 502 : response.status, 'Invalid JSON from headless API', path);
        }
      }
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'msg' in payload
            ? String((payload as { msg?: unknown }).msg ?? `HTTP ${response.status}`)
            : `HTTP ${response.status}`;
        const status = response.status === 400 || response.status === 401 || response.status === 403 || response.status === 404
          ? response.status
          : 502;
        throw new HeadlessApiError(status, message, path);
      }
      return normalizeEnvelope<T>(payload, path, response.status);
    } catch (error) {
      if (error instanceof HeadlessApiError) throw error;
      throw new HeadlessApiError(502, error instanceof Error ? error.message : 'Headless API request failed', path);
    } finally {
      clearTimeout(timer);
    }
  }

  site(locale: string, bypassCache = false): Promise<SiteResponse> {
    return this.get<SiteResponse>('/site', { locale }, { bypassCache });
  }

  routes(locale: string, bypassCache = false): Promise<RoutesResponse> {
    return this.get<RoutesResponse>('/routes', { locale }, { bypassCache });
  }

  content(
    path: string,
    locale: string,
    bypassCache = false,
    authToken?: string,
    query: Record<string, string | undefined> = {}
  ): Promise<ContentResponse> {
    return this.get<ContentResponse>(
      '/content',
      { path, locale, ...query },
      { bypassCache: bypassCache || Boolean(authToken), authToken }
    );
  }

  search(query: string, locale: string, page = 1): Promise<SearchResponse> {
    return this.get<SearchResponse>('/search', { q: query, locale, page });
  }
}
