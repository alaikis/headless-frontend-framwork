import type { ContentResponse, FooterColumn, HeaderLink, HeaderNavItem, NavigationItem, SitePayload, RouteEntry } from './types';
import type { ResolvedConfig } from './config';
import { escapeHtml, escapeAttr, normalizePath, safeHref } from './security';
import { localizeHref, localizePath, normalizeLocaleTag, supportedLocaleCodes } from './i18n';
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

type NavEntry = {
  label: string;
  href: string;
  children?: Array<{ label: string; href: string }>;
};

function normalizedNav(items: Array<NavigationItem | HeaderNavItem> | undefined): NavEntry[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      const label = typeof item?.label === 'string' ? item.label.trim() : '';
      const href = typeof item?.href === 'string' ? item.href.trim() : '';
      if (!label || !href) return null;
      const children = Array.isArray(item.children)
        ? item.children
            .map((child) => {
              const childLabel = typeof child?.label === 'string' ? child.label.trim() : '';
              const childHref = typeof child?.href === 'string' ? child.href.trim() : '';
              if (!childLabel || !childHref) return null;
              return { label: childLabel, href: childHref };
            })
            .filter((child): child is { label: string; href: string } => child !== null)
        : undefined;
      return {
        label,
        href,
        ...(children && children.length ? { children } : {})
      };
    })
    .filter((item): item is NavEntry => item !== null);
}

function safeLocalized(rawHref: string, localize: (href: string) => string): string {
  const safe = safeHref(rawHref || '');
  return safe ? localize(safe) : '';
}

function renderNavLink(item: { label: string; href: string }, currentPath: string, localize: (href: string) => string): string {
  const raw = safeHref(item.href || '/');
  if (!raw) return '';
  const href = localize(raw);
  const active = normalizePath(raw) === normalizePath(currentPath);
  return `<a href="${escapeAttr(href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`;
}

function navHtml(items: Array<NavigationItem | HeaderNavItem> | undefined, currentPath: string, localize: (href: string) => string, menuStyle?: string): string {
  const entries = normalizedNav(items);
  if (entries.length === 0) return '';
  const styleClass = menuStyle && /^[a-z0-9-]{1,20}$/i.test(menuStyle) ? ` hf-nav-${menuStyle}` : '';
  const body = entries
    .map((item) => {
      const children = item.children?.length
        ? `<div class="hf-nav-children">${item.children.map((child) => renderNavLink(child, currentPath, localize)).join('')}</div>`
        : '';
      return `<div class="hf-nav-item">${renderNavLink(item, currentPath, localize)}${children}</div>`;
    })
    .join('');
  return `<nav class="hf-nav${styleClass} hf-desktop-nav" aria-label="Main navigation">${body}</nav>`;
}

function mobileNavHtml(items: Array<NavigationItem | HeaderNavItem> | undefined, currentPath: string, localize: (href: string) => string): string {
  const entries = normalizedNav(items);
  if (entries.length === 0) return '';
  const body = entries
    .map((item) => {
      const children = item.children?.length
        ? `<div class="hf-mobile-nav-children">${item.children.map((child) => renderNavLink(child, currentPath, localize)).join('')}</div>`
        : '';
      return `<div class="hf-mobile-nav-item">${renderNavLink(item, currentPath, localize)}${children}</div>`;
    })
    .join('');
  return `<nav class="hf-mobile-nav" aria-label="Mobile navigation">${body}</nav>`;
}

function actionLink(link: HeaderLink | undefined, localize: (href: string) => string, className: string): string {
  if (!link || typeof link.label !== 'string' || !link.label.trim()) return '';
  const href = safeLocalized(link.href || '', localize);
  if (!href) return '';
  return `<a class="${escapeAttr(className)}" href="${escapeAttr(href)}">${escapeHtml(link.label.trim())}</a>`;
}

function languageMenu(
  site: SitePayload,
  locale: string,
  currentPath: string,
  defaultLocale: string,
  supported: string[]
): string {
  if (supported.length <= 1) return '';
  const locales = site.locales ?? [];
  const labelFor = (code: string) => {
    const found = locales.find((item) => normalizeLocaleTag(item.code) === code);
    return found?.label || code;
  };
  const links = supported
    .map((code) => {
      const href = localizePath(currentPath || '/', code, defaultLocale, supported);
      const active = code === locale;
      return `<a href="${escapeAttr(href)}" lang="${escapeAttr(code)}" hreflang="${escapeAttr(code)}"${active ? ' aria-current="true"' : ''}>${escapeHtml(labelFor(code))}</a>`;
    })
    .join('');
  return `<details class="hf-lang"><summary aria-label="Language">${escapeHtml(labelFor(locale))}</summary><div class="hf-lang-menu">${links}</div></details>`;
}

function headerHtml(input: {
  site: SitePayload;
  locale: string;
  defaultLocale: string;
  supported: string[];
  currentPath: string;
  localize: (href: string) => string;
}): string {
  const { site, locale, defaultLocale, supported, currentPath, localize } = input;
  const header = site.header;
  const logo = (header?.logo && header.logo.trim()) || site.name;
  const logoHref = safeLocalized(header?.logoHref || '/', localize) || localize('/');
  const navItems: Array<NavigationItem | HeaderNavItem> | undefined = header?.navigation?.length ? header.navigation : site.navigation;
  const menuStyle = header?.menuStyle || 'dropdown';
  const utilityLinks = (header?.utilityLinks ?? [])
    .map((link) => actionLink(link, localize, 'hf-utility-link'))
    .filter(Boolean)
    .join('');
  const cta = actionLink(header?.cta, localize, 'hf-btn hf-btn-primary');
  const secondaryCta = actionLink(header?.secondaryCta, localize, 'hf-btn hf-btn-secondary');
  const showLanguage = header?.showLanguage ?? supported.length > 1;
  const lang = showLanguage ? languageMenu(site, locale, currentPath, defaultLocale, supported) : '';
  const actions = `<div class="hf-header-actions">${utilityLinks}${cta}${secondaryCta}${lang}</div>`;
  const desktopNav = navHtml(navItems, currentPath, localize, menuStyle);
  const mobileNav = mobileNavHtml(navItems, currentPath, localize);
  const mobile = mobileNav || utilityLinks || cta || secondaryCta || lang
    ? `<details class="hf-mobile-details"><summary class="hf-mobile-toggle">Menu</summary><div class="hf-mobile-panel">${mobileNav}${utilityLinks || cta || secondaryCta ? `<div class="hf-mobile-actions">${utilityLinks}${cta}${secondaryCta}</div>` : ''}${lang ? `<div class="hf-mobile-lang">${lang}</div>` : ''}</div></details>`
    : '';
  return `<header class="hf-shell-header"><div class="hf-container hf-header-inner"><a class="hf-brand" href="${escapeAttr(logoHref)}">${escapeHtml(logo)}</a>${desktopNav}${actions}${mobile}</div></header>`;
}

function footerLink(link: HeaderLink | undefined, localize: (href: string) => string, className = ''): string {
  if (!link || typeof link.label !== 'string' || !link.label.trim()) return '';
  const href = safeLocalized(link.href || '', localize);
  if (!href) return '';
  return `<a${className ? ` class="${escapeAttr(className)}"` : ''} href="${escapeAttr(href)}">${escapeHtml(link.label.trim())}</a>`;
}

function footerHtml(site: SitePayload, localize: (href: string) => string): string {
  const footer = site.footer;
  const columns: FooterColumn[] = Array.isArray(footer?.columns) ? footer.columns : [];
  const year = new Date().getFullYear();
  const replaceYear = (value: string) => value.replace(/\{year\}/g, String(year));
  const copyright = replaceYear(footer?.copyright || `© ${year} ${site.name}`);
  const brand = (footer?.brand || '').trim();
  const description = (footer?.description || '').trim();
  const brandHtml = brand || description
    ? `<div class="hf-footer-brand">${brand ? `<strong>${escapeHtml(brand)}</strong>` : ''}${description ? `<p>${escapeHtml(description)}</p>` : ''}</div>`
    : '';
  const colsHtml = columns
    .map((col) => {
      const heading = col.heading || col.title || '';
      const links = Array.isArray(col.links) ? col.links : [];
      return `<div><h3>${escapeHtml(heading)}</h3>${links.map((link) => footerLink(link, localize)).join('')}</div>`;
    })
    .join('');
  const bottomLinks = (footer?.links ?? []).map((link) => footerLink(link, localize)).filter(Boolean).join('');
  const ctaHtml = [footer?.ctaPrimary, footer?.ctaSecondary]
    .map((link, index) => footerLink(link, localize, index === 0 ? 'hf-btn hf-btn-primary' : 'hf-btn hf-btn-secondary'))
    .filter(Boolean)
    .join('');
  if (!brandHtml && !colsHtml && !bottomLinks && !ctaHtml && !footer?.note) {
    return `<footer class="hf-shell-footer"><div class="hf-container"><div class="hf-footer-bottom"><span>${escapeHtml(copyright)}</span></div></div></footer>`;
  }
  return `<footer class="hf-shell-footer"><div class="hf-container">${brandHtml}${ctaHtml ? `<div class="hf-footer-cta">${ctaHtml}</div>` : ''}${colsHtml ? `<div class="hf-footer-columns">${colsHtml}</div>` : ''}<div class="hf-footer-bottom"><span>${escapeHtml(copyright)}</span>${bottomLinks ? `<div class="hf-footer-links">${bottomLinks}</div>` : ''}${footer?.note ? `<span>${escapeHtml(footer.note)}</span>` : ''}</div></div></footer>`;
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
  const isHeroFirst = blocks.some((block) => block?.type === 'hero' || block?.type === 'media_hero');
  const pageTitle = !isHeroFirst && content.title ? `<h1 class="hf-page-title">${escapeHtml(content.title)}</h1>` : '';
  const noticeHtml = input.notice?.text
    ? `<div class="hf-notice${input.notice.error ? ' hf-notice--error' : ''}" role="status">${escapeHtml(input.notice.text)}</div>`
    : '';
  const bodyHtml =
    input.customBodyHtml !== undefined
      ? `${noticeHtml}${input.customBodyHtml}`
      : `${noticeHtml}${pageTitle}${rendered.html}`;
  const banner = renderAppBanner(site.aso, locale, localize);
  const header = headerHtml({
    site,
    locale,
    defaultLocale,
    supported,
    currentPath: input.path,
    localize
  });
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
    <script src="/hf-client.js" defer></script>
  </body>
</html>`;
}
