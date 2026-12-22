import type { AsoConfig, ContentResponse, RouteEntry, SeoConfig, SitePayload } from './types';
import type { ResolvedConfig } from './config';
import { escapeAttr, escapeHtml, escapeXml, safeHref, safeImageUrl, serializeJsonLd } from './security';
import { localizePath } from './i18n';

export interface HeadContext {
  site: SitePayload;
  content: ContentResponse;
  route?: RouteEntry;
  locale: string;
  canonicalPath: string;
  origin: string;
  config: ResolvedConfig;
  faq: { question: string; answer: string }[];
  noIndex?: boolean;
}

function absoluteUrl(origin: string, path: string): string {
  if (!origin) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}

export function resolvePageTitle(site: SitePayload, content: ContentResponse, route?: RouteEntry): string {
  const title = content.seo?.title || content.title || route?.title || content.title || site.name;
  const template = site.seo?.titleTemplate;
  const siteName = String(site.seo?.organizationName || site.name || '').trim();
  const includesSiteName = siteName !== '' && title.toLowerCase().includes(siteName.toLowerCase());
  if (template && title) {
    if (includesSiteName) return title;
    return template.replace('{title}', title).replace('%s', title);
  }
  if (template && !title) return site.seo?.defaultTitle || site.name;
  return title || site.seo?.defaultTitle || site.name;
}

export function buildAlternates(site: SitePayload, locale: string, path: string, defaultLocale: string, custom?: { locale: string; path: string }[]): { locale: string; path: string }[] {
  if (custom && custom.length > 0) return custom;
  const codes = (site.locales ?? []).map((item) => item.code);
  const supported = codes.length > 0 ? codes : [defaultLocale];
  return supported.map((code) => ({ locale: code, path: localizePath(path, code, defaultLocale, supported) }));
}

export function buildJsonLd(ctx: HeadContext): unknown[] {
  const { site, content, origin, config } = ctx;
  const pageUrl = absoluteUrl(origin, ctx.canonicalPath || ctx.content.path || '/');
  const baseUrl = origin || '';
  const items: unknown[] = [];
  const orgName = site.seo?.organizationName || site.name;
  items.push({
    '@context': 'https://schema.org',
    '@type': site.seo?.organizationType || 'Organization',
    name: orgName,
    url: baseUrl || pageUrl,
    ...(site.seo?.logo ? { logo: absoluteUrl(origin, safeImageUrl(site.seo.logo) || site.seo.logo) } : {}),
    ...(site.seo?.sameAs && site.seo.sameAs.length ? { sameAs: site.seo.sameAs.filter(Boolean) } : {})
  });
  items.push({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.name,
    url: baseUrl || pageUrl,
    inLanguage: ctx.locale,
    ...(baseUrl
      ? {
          potentialAction: {
            '@type': 'SearchAction',
            target: `${baseUrl}${localizePath('/search', ctx.locale, site.defaultLocale, site.locales?.map((l) => l.code))}?q={search_term_string}`,
            'query-input': 'required name=search_term_string'
          }
        }
      : {})
  });
  const asoJson = buildMobileAppJsonLd(site.aso, origin);
  if (asoJson) items.push(asoJson);
  if (ctx.faq.length > 0) {
    items.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: ctx.faq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer }
      }))
    });
  }
  for (const extra of [...(content.jsonLd ?? []), ...(content.seo?.jsonLd ?? [])]) {
    if (extra && typeof extra === 'object') items.push(extra);
  }
  if (pageUrl) {
    items.push({
      '@context': 'https://schema.org',
      '@type': content.seo?.ogType === 'article' ? 'Article' : 'WebPage',
      name: resolvePageTitle(site, content, ctx.route),
      url: pageUrl,
      inLanguage: ctx.locale,
      ...(content.description || content.seo?.description || site.seo?.description
        ? { description: content.seo?.description || content.description || site.seo?.description }
        : {}),
      ...(content.publishedAt ? { datePublished: content.publishedAt } : {}),
      ...(content.updatedAt ? { dateModified: content.updatedAt } : {}),
      ...(config.specVersion ? { isPartOf: { '@type': 'WebSite', name: site.name, url: baseUrl || pageUrl } } : {})
    });
  }
  return items;
}

function buildMobileAppJsonLd(aso: AsoConfig | undefined, origin: string): Record<string, unknown> | null {
  if (!aso || !aso.appName) return null;
  const urls = [aso.storeUrls?.ios, aso.storeUrls?.android].filter(Boolean) as string[];
  if (!urls.length && !aso.iosAppId && !aso.androidPackage) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: aso.appName,
    operatingSystem: [aso.iosAppId ? 'iOS' : '', aso.androidPackage ? 'Android' : ''].filter(Boolean).join(', ') || 'iOS, Android',
    applicationCategory: 'LifestyleApplication',
    ...(aso.iosAppId ? { identifier: `${aso.iosAppId}` } : {}),
    ...(aso.androidPackage ? { softwareVersion: '', downloadUrl: urls[0] || undefined } : {}),
    ...(urls.length ? { installUrl: urls } : {}),
    ...(aso.storeUrls?.ios ? { sameAs: urls } : {}),
    ...(origin ? { url: origin } : {})
  };
}

function buildAsoMeta(site: SitePayload, locale: string): string {
  const aso = site.aso;
  if (!aso) return '';
  const parts: string[] = [];
  const localizedScheme = aso.deepLinkScheme ? `${aso.deepLinkScheme}://` : '';
  if (aso.iosAppId) {
    parts.push(`<meta name="apple-itunes-app" content="app-id=${escapeAttr(aso.iosAppId)}${localizedScheme ? `, app-argument=${escapeAttr(localizedScheme)}` : ''}">`);
    if (aso.storeUrls?.ios) parts.push(`<meta property="al:ios:url" content="${escapeAttr(localizedScheme || aso.storeUrls.ios)}">`);
    parts.push(`<meta property="al:ios:app_store_id" content="${escapeAttr(aso.iosAppId)}">`);
    parts.push(`<meta property="al:ios:app_name" content="${escapeAttr(aso.appName || '')}">`);
  }
  if (aso.androidPackage) {
    parts.push(`<meta name="google-play-app" content="app-id=${escapeAttr(aso.androidPackage)}">`);
    if (aso.storeUrls?.android) parts.push(`<meta property="al:android:url" content="${escapeAttr(aso.storeUrls.android)}">`);
    parts.push(`<meta property="al:android:package" content="${escapeAttr(aso.androidPackage)}">`);
    parts.push(`<meta property="al:android:app_name" content="${escapeAttr(aso.appName || '')}">`);
    parts.push(`<meta property="al:android:class" content="${escapeAttr(aso.appName || '')}">`);
  }
  parts.push(`<meta property="al:web:url" content="${escapeAttr(site.key ? '/' : '/')}">`);
  return parts.join('\n    ');
}

export function buildHead(ctx: HeadContext): string {
  const { site, content, locale, config } = ctx;
  const seo = site.seo ?? {};
  const title = resolvePageTitle(site, content, ctx.route);
  const description = content.seo?.description || content.description || site.seo?.description || '';
  const keywords = content.seo?.keywords || site.seo?.keywords || [];
  const canonicalPath = content.seo?.canonical || ctx.canonicalPath || content.path || '/';
  const canonical = absoluteUrl(ctx.origin, canonicalPath);
  const noIndex = Boolean(ctx.noIndex || content.seo?.noIndex || ctx.route?.noIndex || !config.indexing);
  const robots = noIndex ? 'noindex, nofollow' : (content.seo?.robots || seo.robots || 'index, follow');
  const imageRaw = content.seo?.ogImage || site.seo?.ogImage || '';
  const image = imageRaw ? absoluteUrl(ctx.origin, safeImageUrl(imageRaw) || imageRaw) : '';
  const ogType = content.seo?.ogType || 'website';
  const twitterCard = content.seo?.twitterCard || (image ? 'summary_large_image' : 'summary');
  const alternates = buildAlternates(site, locale, canonicalPath, site.defaultLocale, content.alternates);
  const jsonLd = buildJsonLd(ctx);
  const lines: string[] = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeAttr(description)}">`,
    keywords.length ? `<meta name="keywords" content="${escapeAttr(keywords.join(', '))}">` : '',
    `<meta name="robots" content="${escapeAttr(robots)}">`,
    `<link rel="canonical" href="${escapeAttr(canonical)}">`,
    ...alternates.map((alt) => `<link rel="alternate" hreflang="${escapeAttr(alt.locale)}" href="${escapeAttr(absoluteUrl(ctx.origin, alt.path))}">`),
    `<link rel="alternate" hreflang="x-default" href="${escapeAttr(absoluteUrl(ctx.origin, alternates.find((a) => a.locale === site.defaultLocale)?.path || canonicalPath))}">`,
    `<meta property="og:type" content="${escapeAttr(ogType)}">`,
    `<meta property="og:title" content="${escapeAttr(title)}">`,
    `<meta property="og:description" content="${escapeAttr(description)}">`,
    `<meta property="og:url" content="${escapeAttr(canonical)}">`,
    `<meta property="og:site_name" content="${escapeAttr(site.name)}">`,
    `<meta property="og:locale" content="${escapeAttr(locale)}">`,
    image ? `<meta property="og:image" content="${escapeAttr(image)}">` : '',
    `<meta name="twitter:card" content="${escapeAttr(twitterCard)}">`,
    `<meta name="twitter:title" content="${escapeAttr(title)}">`,
    `<meta name="twitter:description" content="${escapeAttr(description)}">`,
    image ? `<meta name="twitter:image" content="${escapeAttr(image)}">` : '',
    seo.twitterHandle ? `<meta name="twitter:site" content="${escapeAttr(seo.twitterHandle)}">` : '',
    `<meta name="theme-color" content="${escapeAttr(seo.themeColor || '#ffffff')}">`,
    `<link rel="manifest" href="/app.webmanifest">`,
    buildAsoMeta(site, locale),
    ...jsonLd.map((item) => `<script type="application/ld+json">${serializeJsonLd(item)}</script>`)
  ];
  return lines.filter(Boolean).join('\n    ');
}

export function buildSitemap(
  origin: string,
  site: SitePayload,
  routes: RouteEntry[],
  localeRoutes?: Map<string, RouteEntry[]>
): string {
  const defaultLocale = site.defaultLocale || 'en';
  const locales = (site.locales ?? []).map((l) => l.code);
  const supported = locales.length > 0 ? locales : [defaultLocale];
  const byLocale = localeRoutes ?? new Map<string, RouteEntry[]>([[defaultLocale, routes]]);
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const locale of supported) {
    const entries = byLocale.get(locale) ?? (locale === defaultLocale ? routes : []);
    for (const route of entries) {
      if (route.noIndex) continue;
      const path = localizePath(route.path, locale, defaultLocale, supported);
      const loc = absoluteUrl(origin, path);
      const key = `${loc}|${route.lastmod ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const altLinks = supported
        .map((code) => {
          const altPath = localizePath(route.path, code, defaultLocale, supported);
          return `<xhtml:link rel="alternate" hreflang="${escapeXml(code)}" href="${escapeXml(absoluteUrl(origin, altPath))}"/>`;
        })
        .join('');
      const altDefault = `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(absoluteUrl(origin, localizePath(route.path, defaultLocale, defaultLocale, supported)))}"/>`;
      urls.push(
        `<url><loc>${escapeXml(loc)}</loc>${route.lastmod ? `<lastmod>${escapeXml(route.lastmod)}</lastmod>` : ''}${route.changefreq ? `<changefreq>${escapeXml(route.changefreq)}</changefreq>` : ''}${typeof route.priority === 'number' ? `<priority>${route.priority.toFixed(1)}</priority>` : ''}${altLinks}${altDefault}</url>`
      );
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

export function buildRobots(origin: string, indexing: boolean): string {
  if (!indexing) {
    return 'User-agent: *\nDisallow: /\n';
  }
  return `User-agent: *\nAllow: /\n${origin ? `Sitemap: ${absoluteUrl(origin, '/sitemap.xml')}\n` : ''}`;
}

export function buildLlms(
  site: SitePayload,
  routes: RouteEntry[],
  locale: string,
  origin: string,
  pageTexts: Map<string, { title: string; description: string; text: string }>
): string {
  const defaultLocale = site.defaultLocale || 'en';
  const lines: string[] = [];
  lines.push(`# ${site.name}`);
  lines.push('');
  if (site.seo?.description) {
    lines.push(`> ${site.seo.description}`);
    lines.push('');
  }
  lines.push(`Site: ${origin || '/'}`);
  lines.push(`Locale: ${locale}${defaultLocale !== locale ? ` (default: ${defaultLocale})` : ''}`);
  lines.push('');
  lines.push('## Key pages');
  lines.push('');
  const visibleRoutes = routes.filter((route) => !route.noIndex);
  if (visibleRoutes.length === 0) {
    lines.push('- [Home](/)');
  }
  for (const route of visibleRoutes) {
    const path = route.path || '/';
    const title = route.title || path;
    const desc = route.description || '';
    lines.push(`- [${title}](${origin ? absoluteUrl(origin, path) : path})${desc ? `: ${desc}` : ''}`);
  }
  if (pageTexts.size > 0) {
    lines.push('');
    lines.push('## Content');
    for (const route of visibleRoutes) {
      const page = pageTexts.get(route.path || '/');
      if (!page || !page.text.trim()) continue;
      lines.push('');
      lines.push(`### ${page.title || route.title || route.path}`);
      lines.push('');
      if (page.description) lines.push(`> ${page.description}`);
      lines.push('');
      lines.push(page.text.trim());
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function buildAppManifest(site: SitePayload, origin: string): Record<string, unknown> {
  const aso = site.aso;
  const manifest = aso?.manifest ?? {};
  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  const name = String(manifest.name ?? aso?.appName ?? site.name);
  const shortName = String(manifest.short_name ?? aso?.appName ?? name);
  return {
    name,
    short_name: shortName,
    start_url: String(manifest.start_url ?? localizePath('/', site.defaultLocale || 'en', site.defaultLocale || 'en')),
    display: String(manifest.display ?? 'standalone'),
    background_color: String(manifest.background_color ?? site.seo?.themeColor ?? '#ffffff'),
    theme_color: String(manifest.theme_color ?? site.seo?.themeColor ?? '#000000'),
    ...(origin ? { scope: '/' } : {}),
    ...(icons.length > 0 ? { icons } : {}),
    ...manifest
  };
}

export function buildErrorPageHtml(status: number, title: string, message: string, siteName = 'Site'): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${escapeHtml(title)}</title><style>body{font-family:system-ui,sans-serif;background:#f7f8f7;color:#161d19;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh}.box{max-width:560px;padding:32px;text-align:center}h1{font-size:42px;margin:0 0 8px}p{color:#5c6861}.brand{font-weight:800;color:#00b96b}</style></head><body><main class="box"><div class="brand">${escapeHtml(siteName)}</div><h1>${escapeHtml(status)}</h1><p>${escapeHtml(title)}</p><p>${escapeHtml(message)}</p></main></body></html>`;
}
