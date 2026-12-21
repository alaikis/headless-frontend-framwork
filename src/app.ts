import { Hono } from 'hono';
import type { Context } from 'hono';
import { resolveConfig, type ResolvedConfig } from './config';
import { HeadlessApiError, HeadlessClient } from './client';
import { detectLocaleFromRequest, localizePath, normalizeLocaleTag, supportedLocaleCodes } from './i18n';
import { normalizePath, escapeHtml } from './security';
import { renderDocument } from './shell';
import {
  buildAppManifest,
  buildErrorPageHtml,
  buildLlms,
  buildRobots,
  buildSitemap
} from './seo';
import { extractTextFromBlocks, normalizeBlocks } from './render-blocks';
import type { ContentResponse, Env, RouteEntry, SearchResponse, SitePayload, SiteResponse } from './types';
import { FRAMEWORK_NAME, FRAMEWORK_VERSION, SPEC_VERSION } from './version';

export interface AppOptions {
  fetchImpl?: typeof fetch;
}

const CACHE_DOCUMENT = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';
const CACHE_DATA = 'public, max-age=0, s-maxage=120, stale-while-revalidate=600';

function originFor(c: Context, config: ResolvedConfig): string {
  const configured = config.publicOrigin.replace(/\/+$/, '');
  if (configured) return configured;
  try {
    return new URL(c.req.url).origin;
  } catch {
    return '';
  }
}

function html(c: Context, body: string, status = 200, cacheControl?: string) {
  const headers: Record<string, string> = {
    'content-type': 'text/html; charset=utf-8',
    'x-headless-framework': FRAMEWORK_VERSION,
    'x-headless-spec-version': SPEC_VERSION
  };
  if (cacheControl) headers['cache-control'] = cacheControl;
  return new Response(body, { status, headers });
}

function text(c: Context, body: string, contentType: string, cacheControl: string) {
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': contentType,
      'cache-control': cacheControl,
      'x-headless-framework': FRAMEWORK_VERSION
    }
  });
}

function json(c: Context, body: unknown, status = 200, cacheControl?: string) {
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'x-headless-framework': FRAMEWORK_VERSION
  };
  if (cacheControl) headers['cache-control'] = cacheControl;
  return new Response(JSON.stringify(body), { status, headers });
}

async function loadSiteSafe(client: HeadlessClient, locale: string, bypassCache: boolean): Promise<SitePayload> {
  const response: SiteResponse = await client.site(locale, bypassCache);
  if (!response || !response.site) throw new HeadlessApiError(502, 'Invalid site payload from headless backend', '/site');
  return response.site;
}

function localePathFor(path: string, locale: string, site: SitePayload): string {
  const defaultLocale = normalizeLocaleTag(site.defaultLocale || 'en');
  const supported = supportedLocaleCodes(site.locales, defaultLocale);
  const canonical = path || '/';
  return localizePath(canonical, locale, defaultLocale, supported);
}

async function renderErrorDocument(
  c: Context,
  client: HeadlessClient,
  config: ResolvedConfig,
  site: SitePayload | null,
  locale: string,
  path: string,
  status: number,
  title: string,
  message: string,
  noIndex = true
): Promise<Response> {
  if (!site) {
    return html(c, buildErrorPageHtml(status, title, message), status, 'no-store');
  }
  const origin = originFor(c, config);
  const content: ContentResponse = {
    title,
    description: message,
    seo: { noIndex: true },
    body: { blocks: [] }
  };
  const doc = renderDocument({
    config,
    site,
    content,
    locale,
    path,
    canonicalPath: localePathFor(path, locale, site),
    origin,
    status,
    noIndex,
    customBodyHtml: `<section class="hf-error"><h1>${escapeHtml(status)}</h1><p>${escapeHtml(message)}</p></section>`
  });
  return html(c, doc, status, 'no-store');
}

export function createApp(options: AppOptions = {}) {
  const app = new Hono<{ Bindings: Env }>();

  app.get('/health', (c) => {
    let specVersion = SPEC_VERSION;
    try {
      specVersion = resolveConfig(c.env).specVersion;
    } catch {
      // report default even when env is not complete
    }
    return json(c, {
      status: 'ok',
      framework: FRAMEWORK_NAME,
      version: FRAMEWORK_VERSION,
      specVersion,
      loadingSpec: 'headless-frontend-framework/v1'
    });
  });

  app.get('/robots.txt', (c) => {
    try {
      const config = resolveConfig(c.env);
      const origin = originFor(c, config);
      return text(c, buildRobots(origin, config.indexing), 'text/plain; charset=utf-8', CACHE_DATA);
    } catch (error) {
      return text(c, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8', 'no-store');
    }
  });

  app.get('/sitemap.xml', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const supported = supportedLocaleCodes(boot.locales, defaultLocale);
      const origin = originFor(c, config);
      const byLocale = new Map<string, RouteEntry[]>();
      const results = await Promise.all(
        supported.map(async (locale) => {
          try {
            const data = await client.routes(locale);
            return [locale, Array.isArray(data.routes) ? data.routes : []] as const;
          } catch {
            return [locale, [] as RouteEntry[]] as const;
          }
        })
      );
      for (const [locale, routes] of results) byLocale.set(locale, routes);
      const defaultRoutes = byLocale.get(defaultLocale) ?? [];
      return text(c, buildSitemap(origin, boot, defaultRoutes, byLocale), 'application/xml; charset=utf-8', CACHE_DATA);
    } catch (error) {
      return text(c, '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n', 'application/xml; charset=utf-8', 'no-store');
    }
  });

  app.get('/llms.txt', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const routesData = await client.routes(defaultLocale).catch(() => ({ routes: [] as RouteEntry[] }));
      const origin = originFor(c, config);
      const body = buildLlms(boot, routesData.routes ?? [], defaultLocale, origin, new Map());
      return text(c, body, 'text/plain; charset=utf-8', CACHE_DATA);
    } catch {
      return text(c, '# LLMs\n\nSite metadata unavailable.\n', 'text/plain; charset=utf-8', 'no-store');
    }
  });

  app.get('/llms-full.txt', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const routesData = await client.routes(defaultLocale).catch(() => ({ routes: [] as RouteEntry[] }));
      const routes = (routesData.routes ?? []).filter((route) => !route.noIndex).slice(0, config.llmsFullMaxRoutes);
      const origin = originFor(c, config);
      const pageTexts = new Map<string, { title: string; description: string; text: string }>();
      const results = await Promise.all(
        routes.map(async (route) => {
          try {
            const content = await client.content(route.path || '/', defaultLocale);
            const blocks = normalizeBlocks(content.body);
            const lines = extractTextFromBlocks(blocks);
            return [route.path || '/', {
              title: content.title || route.title || route.path || '/',
              description: content.seo?.description || content.description || route.description || '',
              text: lines.join('\n\n')
            }] as const;
          } catch {
            return null;
          }
        })
      );
      for (const entry of results) {
        if (entry) pageTexts.set(entry[0], entry[1]);
      }
      const body = buildLlms(boot, routesData.routes ?? [], defaultLocale, origin, pageTexts);
      return text(c, body, 'text/plain; charset=utf-8', CACHE_DATA);
    } catch {
      return text(c, '# LLMs\n\nSite content unavailable.\n', 'text/plain; charset=utf-8', 'no-store');
    }
  });

  app.get('/app.webmanifest', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const site = await loadSiteSafe(client, '', false);
      const manifest = buildAppManifest(site, originFor(c, config));
      return text(c, JSON.stringify(manifest), 'application/manifest+json; charset=utf-8', CACHE_DATA);
    } catch {
      return json(c, { error: 'manifest unavailable' }, 502, 'no-store');
    }
  });

  app.get('/.well-known/apple-app-site-association', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const site = await loadSiteSafe(client, '', false);
      const data = site.aso?.appleAppSiteAssociation;
      if (!data) return json(c, { error: 'not configured' }, 404, 'no-store');
      return text(c, JSON.stringify(data), 'application/json; charset=utf-8', CACHE_DATA);
    } catch {
      return json(c, { error: 'not available' }, 502, 'no-store');
    }
  });

  app.get('/.well-known/assetlinks.json', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const site = await loadSiteSafe(client, '', false);
      const data = site.aso?.androidAssetLinks;
      if (!Array.isArray(data) || data.length === 0) return json(c, { error: 'not configured' }, 404, 'no-store');
      return text(c, JSON.stringify(data), 'application/json; charset=utf-8', CACHE_DATA);
    } catch {
      return json(c, { error: 'not available' }, 502, 'no-store');
    }
  });

  app.get('/search', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = new HeadlessClient(config, options.fetchImpl);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const supported = supportedLocaleCodes(boot.locales, defaultLocale);
      const url = new URL(c.req.url);
      const detection = detectLocaleFromRequest({
        pathname: '/search',
        searchParams: url.searchParams,
        cookieHeader: c.req.header('cookie'),
        acceptLanguage: c.req.header('accept-language'),
        supported,
        defaultLocale
      });
      const locale = detection.locale;
      const site = locale === defaultLocale ? boot : await loadSiteSafe(client, locale, false).catch(() => boot);
      const query = (url.searchParams.get('q') || '').trim();
      let searchData: SearchResponse = { items: [], total: 0 };
      if (query) {
        try {
          searchData = await client.search(query, locale, Number(url.searchParams.get('page')) || 1);
        } catch {
          searchData = { items: [], total: 0 };
        }
      }
      const origin = originFor(c, config);
      const items = Array.isArray(searchData.items) ? searchData.items : [];
      const resultsHtml = query
        ? `${items.length ? items.map((item) => `<article class="hf-search-result"><h2><a href="${escapeHtml(localizePath(item.url || '#', locale, defaultLocale, supported))}">${escapeHtml(item.title)}</a></h2>${item.excerpt ? `<p>${escapeHtml(item.excerpt)}</p>` : ''}</article>`).join('') : '<p>No results found.</p>'}`
        : '<p>Enter a keyword to search.</p>';
      const formHtml = `<form class="hf-search-form" role="search" method="get" action="${escapeHtml(localizePath('/search', locale, defaultLocale, supported))}"><label class="sr-only" for="hf-q">Search</label><input id="hf-q" type="search" name="q" value="${escapeHtml(query)}" placeholder="Search"><button class="hf-btn" type="submit">Search</button></form>`;
      const doc = renderDocument({
        config,
        site,
        content: { title: 'Search', description: query ? `Search results for ${query}` : 'Site search', seo: { noIndex: true } },
        locale,
        path: '/search',
        canonicalPath: '/search',
        origin,
        noIndex: true,
        customBodyHtml: `<h1 class="hf-page-title">Search</h1>${formHtml}${resultsHtml}`
      });
      return html(c, doc, 200, 'no-store');
    } catch (error) {
      const status = error instanceof HeadlessApiError ? error.status : 502;
      return html(c, buildErrorPageHtml(status === 404 ? 404 : 502, 'Search unavailable', 'Could not load search results.'), status === 404 ? 404 : 502, 'no-store');
    }
  });

  app.on(['GET', 'HEAD'], '*', async (c) => {
    let config: ResolvedConfig | null = null;
    let client: HeadlessClient | null = null;
    let site: SitePayload | null = null;
    let locale = 'en';
    let requestPath = '/';
    try {
      config = resolveConfig(c.env);
      client = new HeadlessClient(config, options.fetchImpl);
      const bypassCache = c.req.header('x-hff-no-cache') === '1';
      const url = new URL(c.req.url);
      requestPath = url.pathname || '/';
      if (requestPath.startsWith('/.well-known/')) {
        return html(c, buildErrorPageHtml(404, 'Not found', 'The requested resource was not found.'), 404, 'no-store');
      }
      const boot = await loadSiteSafe(client, '', bypassCache);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const supported = supportedLocaleCodes(boot.locales, defaultLocale);
      const detection = detectLocaleFromRequest({
        pathname: requestPath,
        searchParams: url.searchParams,
        cookieHeader: c.req.header('cookie'),
        acceptLanguage: c.req.header('accept-language'),
        supported,
        defaultLocale
      });
      locale = detection.locale;
      requestPath = normalizePath(detection.path || '/');
      site = locale === defaultLocale ? boot : await loadSiteSafe(client, locale, bypassCache).catch(() => boot);
      const origin = originFor(c, config);

      const [routesResult, contentResult] = await Promise.allSettled([
        client.routes(locale, bypassCache),
        client.content(requestPath, locale, bypassCache)
      ]);

      if (contentResult.status === 'rejected') {
        const error = contentResult.reason;
        const status = error instanceof HeadlessApiError && error.status === 404 ? 404 : 502;
        if (status === 404) {
          return renderErrorDocument(c, client, config, site, locale, requestPath, 404, 'Page not found', 'The requested page could not be found.', true);
        }
        return renderErrorDocument(c, client, config, site, locale, requestPath, 502, 'Service unavailable', 'The headless backend is temporarily unavailable.', true);
      }

      const content = contentResult.value;
      const route: RouteEntry | undefined =
        routesResult.status === 'fulfilled' && Array.isArray(routesResult.value.routes)
          ? routesResult.value.routes.find((item) => normalizePath(item.path || '/') === requestPath)
          : undefined;
      if (!content || typeof content !== 'object') {
        return renderErrorDocument(c, client, config, site, locale, requestPath, 404, 'Page not found', 'The requested page could not be found.', true);
      }
      const canonicalPath = content.seo?.canonical || localePathFor(content.path || requestPath, locale, site);
      const noIndex = Boolean(content.seo?.noIndex || route?.noIndex || !config.indexing);
      const doc = renderDocument({
        config,
        site,
        content,
        route,
        locale,
        path: requestPath,
        canonicalPath,
        origin,
        noIndex
      });
      const cacheControl = noIndex ? 'no-store' : CACHE_DOCUMENT;
      return html(c, doc, 200, cacheControl);
    } catch (error) {
      const status = error instanceof HeadlessApiError ? (error.status === 404 ? 404 : 502) : 502;
      try {
        if (client && config) {
          const safeSite = site ?? (await loadSiteSafe(client, locale, false).catch(() => null));
          if (safeSite) {
            return await renderErrorDocument(
              c,
              client,
              config,
              safeSite,
              locale,
              requestPath,
              status === 404 ? 404 : 502,
              status === 404 ? 'Page not found' : 'Service unavailable',
              status === 404 ? 'The requested page could not be found.' : 'The headless backend is temporarily unavailable.',
              true
            );
          }
        }
      } catch {
        // fall through to static error page
      }
      const message = error instanceof Error ? error.message : 'Unexpected error';
      return html(c, buildErrorPageHtml(status === 404 ? 404 : 502, status === 404 ? 'Not found' : 'Service unavailable', message), status === 404 ? 404 : 502, 'no-store');
    }
  });

  return app;
}
