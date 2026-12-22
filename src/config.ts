import type { Env } from './types';
import { SPEC_VERSION } from './version';

export interface ResolvedConfig {
  apiOrigin: string;
  site: string;
  host?: string;
  specVersion: string;
  publicOrigin: string;
  indexing: boolean;
  cacheTtlMs: number;
  timeoutMs: number;
  llmsFullMaxRoutes: number;
}

const DEFAULT_CACHE_TTL = 60;
const DEFAULT_TIMEOUT = 8000;
const DEFAULT_LLMS_ROUTES = 40;

export function resolveConfig(env: Env): ResolvedConfig {
  const rawOrigin = String(env.HEADLESS_API_ORIGIN ?? '').trim();
  if (!rawOrigin) {
    throw new Error('HEADLESS_API_ORIGIN is required');
  }
  let originUrl: URL;
  try {
    originUrl = new URL(rawOrigin);
  } catch {
    throw new Error('HEADLESS_API_ORIGIN must be a valid http(s) URL');
  }
  if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
    throw new Error('HEADLESS_API_ORIGIN must use http or https');
  }
  const apiOrigin = originUrl.origin + originUrl.pathname.replace(/\/+$/, '');
  const site = String(env.HEADLESS_SITE ?? 'default').trim() || 'default';
  const specVersion = String(env.HEADLESS_SPEC_VERSION ?? SPEC_VERSION).trim() || SPEC_VERSION;
  const publicOrigin = String(env.PUBLIC_ORIGIN ?? '').trim().replace(/\/+$/, '');
  const indexingRaw = String(env.SEO_INDEXING ?? 'true').trim().toLowerCase();
  const indexing = !(indexingRaw === 'false' || indexingRaw === '0' || indexingRaw === 'no');
  const cacheParsed = Number.parseInt(String(env.HEADLESS_CACHE_TTL ?? ''), 10);
  const cacheTtlMs = (Number.isFinite(cacheParsed) && cacheParsed >= 0 ? cacheParsed : DEFAULT_CACHE_TTL) * 1000;
  const timeoutParsed = Number.parseInt(String(env.HEADLESS_TIMEOUT_MS ?? ''), 10);
  const timeoutMs = Number.isFinite(timeoutParsed) && timeoutParsed >= 500 ? timeoutParsed : DEFAULT_TIMEOUT;
  const llmsParsed = Number.parseInt(String(env.HEADLESS_LLMS_FULL_MAX_ROUTES ?? ''), 10);
  const llmsFullMaxRoutes = Number.isFinite(llmsParsed) && llmsParsed > 0 ? Math.min(llmsParsed, 200) : DEFAULT_LLMS_ROUTES;
  return { apiOrigin, site, specVersion, publicOrigin, indexing, cacheTtlMs, timeoutMs, llmsFullMaxRoutes };
}
