import type { ContentResponse, NavigationItem, SitePayload, RouteEntry } from './types';
import type { ResolvedConfig } from './config';
import { escapeHtml, escapeAttr, normalizePath } from './security';
import { localizeHref, normalizeLocaleTag, supportedLocaleCodes } from './i18n';
import { buildHead } from './seo';
import { buildThemeCss } from './theme';
import { normalizeBlocks, renderAppBanner, renderBlocks, localizeAllBlockHrefs } from './render-blocks';
import { FRAMEWORK_NAME, FRAMEWORK_VERSION } from './version';

export interface DocumentInput {
  config: ResolvedConfig;
  site: SitePayload;
  content: ContentResponse;
  route?: RouteEntry;
  locale: string;
  path: string;
  canonicalPath: string;
  origin: string;
  status?: number;
  noIndex?: boolean;
  customBodyHtml?: string;
  notice?: { text: string; error?: boolean };
}

function navHtml(items: NavigationItem[] | undefined, currentPath: string, localize: (href: string) => string): string {
  if (!items || items.length === 0) return '';
  const renderItem = (item: NavigationItem, depth = 0): string => {
    const href = localize(item.href || '/');
    const active = normalizePath(item.href || '/') === normalizePath(currentPath);
    const children = depth < 1 && Array.isArray(item.children) ? item.children.map((child) => renderItem(child, depth + 1)).join('') : '';
    return `<a href="${escapeAttr(href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a>${children}`;
  };
  return `<nav class="hf-nav" aria-label="Main navigation">${items.map((item) => renderItem(item)).join('')}</nav>`;
}

function footerHtml(site: SitePayload, localize: (href: string) => string): string {
  const footer = site.footer;
  const columns = footer?.columns ?? [];
  const year = new Date().getFullYear();
  const copyright = footer?.copyright || `© ${year} ${site.name}`;
  if (columns.length === 0 && !footer?.note) {
    return `<footer class="hf-shell-footer"><div class="hf-container"><div class="hf-footer-bottom"><span>${escapeHtml(copyright)}</span></div></div></footer>`;
  }
  const colsHtml = columns
    .map((col) => `<div><h3>${escapeHtml(col.title)}</h3>${(col.links || []).map((link) => `<a href="${escapeAttr(localize(link.href))}">${escapeHtml(link.label)}</a>`).join('')}</div>`)
    .join('');
  return `<footer class="hf-shell-footer"><div class="hf-container">${colsHtml ? `<div class="hf-footer-columns">${colsHtml}</div>` : ''}<div class="hf-footer-bottom"><span>${escapeHtml(copyright)}</span>${footer?.note ? `<span>${escapeHtml(footer.note)}</span>` : ''}</div></div></footer>`;
}

export function renderDocument(input: DocumentInput): string {
  const { site, content, config } = input;
  const defaultLocale = normalizeLocaleTag(site.defaultLocale || 'en');
  const supported = supportedLocaleCodes(site.locales, defaultLocale);
  const locale = normalizeLocaleTag(input.locale) || defaultLocale;
  const localeInfo = (site.locales ?? []).find((item) => normalizeLocaleTag(item.code) === locale);
  const dir = localeInfo?.dir === 'rtl' ? 'rtl' : 'ltr';
  const localize = (href: string) => localizeHref(href, locale, defaultLocale, supported);
  const blocks = localizeAllBlockHrefs(normalizeBlocks(content.body), {
    site,
    locale,
    defaultLocale,
    supportedLocales: supported,
    localize
  });
  const rendered = renderBlocks(blocks, {
    site,
    locale,
    defaultLocale,
    supportedLocales: supported,
    localize
  });
  const head = buildHead({
    site,
    content,
    route: input.route,
    locale,
    canonicalPath: input.canonicalPath,
    origin: input.origin,
    config,
    faq: rendered.faq,
    noIndex: input.noIndex
  });
  const themeCss = buildThemeCss(site.theme?.tokens, site.theme?.css);
  const isHeroFirst = blocks.some((block) => block?.type === 'hero');
  const pageTitle = !isHeroFirst && content.title ? `<h1 class="hf-page-title">${escapeHtml(content.title)}</h1>` : '';
  const noticeHtml = input.notice?.text
    ? `<div class="hf-notice${input.notice.error ? ' hf-notice--error' : ''}" role="status">${escapeHtml(input.notice.text)}</div>`
    : '';
  const bodyHtml =
    input.customBodyHtml !== undefined
      ? `${noticeHtml}${input.customBodyHtml}`
      : `${noticeHtml}${pageTitle}${rendered.html}`;
  const banner = renderAppBanner(site.aso, locale, localize);
  const header = `<header class="hf-shell-header"><div class="hf-container hf-header-inner"><a class="hf-brand" href="${escapeAttr(localize('/'))}">${escapeHtml(site.name)}</a>${navHtml(site.navigation, input.path, localize)}</div></header>`;
  return `<!DOCTYPE html>
<html lang="${escapeAttr(locale)}" dir="${dir}">
  <head>
    ${head}
    <meta name="generator" content="${FRAMEWORK_NAME} ${FRAMEWORK_VERSION}">
    <style>${themeCss}</style>
  </head>
  <body>
    ${header}
    ${banner}
    <main class="hf-main" id="main">
      <article class="hf-article">${bodyHtml}</article>
    </main>
    ${footerHtml(site, localize)}
  </body>
</html>`;
}
