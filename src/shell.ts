import type { ContentResponse, FooterColumn, HeaderLink, HeaderNavItem, NavigationItem, SitePayload, RouteEntry } from './types';
import type { ResolvedConfig } from './config';
import { escapeHtml, escapeAttr, normalizePath, safeHref } from './security';
import { localizeHref, localizePath, normalizeLocaleTag, supportedLocaleCodes } from './i18n';
import { buildHead } from './seo';
import { buildThemeCss } from './theme';
import { normalizeBlocks, renderAppBanner, renderBlocks, localizeAllBlockHrefs, heroImageForBlocks } from './render-blocks';
import { translationTargetLang } from './translation';
import { E2C_LOGO_SVG } from './logo';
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
  includeTranslationClient?: boolean;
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

function safeLocalizedHref(rawHref: string, localize: (href: string) => string): string {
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

function navHtml(items: Array<NavigationItem | HeaderNavItem> | undefined, currentPath: string, localize: (href: string) => string): string {
  const entries = normalizedNav(items);
  if (entries.length === 0) return '';
  const body = entries
    .map((item) => {
      const children = item.children ?? [];
      if (children.length === 0) return renderNavLink(item, currentPath, localize);
      return `<details class="nav-drop"><summary>${escapeHtml(item.label)}</summary><div class="nav-menu">${children.map((child) => renderNavLink(child, currentPath, localize)).join('')}</div></details>`;
    })
    .join('');
  return `<nav class="site-nav" id="primary-navigation" aria-label="Primary">${body}</nav>`;
}

function actionLink(link: HeaderLink | undefined, localize: (href: string) => string, className: string): string {
  if (!link || typeof link.label !== 'string' || !link.label.trim()) return '';
  const href = safeLocalizedHref(link.href || '', localize);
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
  return `<details class="lang-switch"><summary aria-label="Language">${escapeHtml(labelFor(locale))}</summary><div class="lang-menu">${links}</div></details>`;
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
  const rawLogo = (header?.logo || '').trim();
  const logoIsImage = /^(?:https?:)?\/\/|^\//i.test(rawLogo) && !/\s/.test(rawLogo) && rawLogo.length <= 500;
  const logoSrc = logoIsImage ? (rawLogo.startsWith('//') ? `https:${rawLogo}` : rawLogo) : '';
  const brandLabel = (site.name || 'E2C Energy').trim() || 'E2C Energy';
  const brandMark = logoSrc
    ? `<img class="site-brand-logo" src="${escapeAttr(logoSrc)}" alt="${escapeAttr(brandLabel)}" loading="eager" decoding="async">`
    : `<span class="site-brand-mark" aria-hidden="true">${E2C_LOGO_SVG}</span>`;
  const logoHref = safeLocalizedHref(header?.logoHref || '/', localize) || localize('/');
  const navItems: Array<NavigationItem | HeaderNavItem> | undefined = header?.navigation?.length ? header.navigation : site.navigation;
  const menuStyle = header?.menuStyle && /^[a-z0-9-]{1,20}$/i.test(header.menuStyle) ? header.menuStyle : 'dropdown';
  const utilityLinks = (header?.utilityLinks ?? [])
    .map((link) => actionLink(link, localize, 'header-link'))
    .filter(Boolean)
    .join('');
  const cta = actionLink(header?.cta, localize, 'btn btn-sm');
  const secondaryCta = actionLink(header?.secondaryCta, localize, 'btn btn-sm btn-outline');
  const showLanguage = header?.showLanguage ?? supported.length > 1;
  const lang = showLanguage ? languageMenu(site, locale, currentPath, defaultLocale, supported) : '';
  return `<header class="site-header${menuStyle === 'mega' ? ' site-header--mega' : ''}"><a class="site-brand" href="${escapeAttr(logoHref)}" aria-label="${escapeAttr(brandLabel)}">${brandMark}</a>${navHtml(navItems, currentPath, localize)}<div class="header-actions">${cta}${secondaryCta}${utilityLinks}${lang}</div><button type="button" class="mobile-nav-toggle" aria-label="Menu" aria-expanded="false" aria-controls="primary-navigation"><span aria-hidden="true">☰</span></button></header>`;
}

function footerLink(link: HeaderLink | undefined, localize: (href: string) => string, className = ''): string {
  if (!link || typeof link.label !== 'string' || !link.label.trim()) return '';
  const href = safeLocalizedHref(link.href || '', localize);
  if (!href) return '';
  return `<a${className ? ` class="${escapeAttr(className)}"` : ''} href="${escapeAttr(href)}">${escapeHtml(link.label.trim())}</a>`;
}

function footerHtml(site: SitePayload, localize: (href: string) => string): string {
  const footer = site.footer;
  const columns: FooterColumn[] = Array.isArray(footer?.columns) ? footer.columns : [];
  const year = new Date().getFullYear();
  const replaceYear = (value: string) => value.replace(/\{year\}/g, String(year));
  const copyright = replaceYear(footer?.copyright || `© ${year} ${site.name}`);
  const brand = (footer?.brand || site.name).trim();
  const description = (footer?.description || '').trim();
  const brandBlock = `<div><div class="hf-footer-brand-row"><span class="site-brand-mark site-brand-mark--footer" aria-hidden="true">${E2C_LOGO_SVG}</span><strong>${escapeHtml(brand)}</strong></div>${description ? `<p class="muted">${escapeHtml(description)}</p>` : ''}</div>`;
  const colsHtml = columns
    .map((col) => {
      const heading = col.heading || col.title || '';
      const links = Array.isArray(col.links) ? col.links : [];
      return `<div><strong>${escapeHtml(heading)}</strong><ul>${links.map((link) => `<li>${footerLink(link, localize)}</li>`).join('')}</ul></div>`;
    })
    .join('');
  const legalLinks = (footer?.links ?? [])
    .map((link) => footerLink(link, localize))
    .filter(Boolean)
    .join(' · ');
  const cookieSettings = safeLocalizedHref('/cookie-settings', localize);
  const ctaPrimary = footerLink(footer?.ctaPrimary, localize, 'btn');
  const ctaSecondary = footerLink(footer?.ctaSecondary, localize, 'btn btn-outline');
  const mobileCta = ctaPrimary || ctaSecondary ? `<div class="mobile-cta">${ctaPrimary}${ctaSecondary}</div>` : '';
  return `<footer class="site-footer"><div class="footer-grid">${brandBlock}${colsHtml}</div><div class="footer-bottom"><span>${escapeHtml(copyright)}</span>${legalLinks ? `<span class="footer-legal">${legalLinks}</span>` : ''}${cookieSettings ? `<a class="link-button" href="${escapeAttr(cookieSettings)}">Cookie settings</a>` : ''}${footer?.note ? `<span>${escapeHtml(footer.note)}</span>` : ''}</div>${mobileCta}</footer>`;
}

function leadModalHtml(site: SitePayload, localize: (href: string) => string): string {
  const lead = site.leadModal;
  if (!lead) return '';
  const fields = (lead.fields || [])
    .map((field) => {
      const name = escapeAttr(field.name);
      const placeholder = field.placeholder ? ` placeholder="${escapeAttr(field.placeholder)}"` : '';
      const required = field.required ? ' required' : '';
      if (field.type === 'textarea') {
        return `<label style="grid-column:1/-1">${escapeHtml(field.label)}<textarea name="${name}" rows="4"${required}${placeholder}></textarea></label>`;
      }
      const type = field.type === 'email' || field.type === 'tel' || field.type === 'url' ? field.type : 'text';
      return `<label>${escapeHtml(field.label)}<input type="${type}" name="${name}"${required}${placeholder}></label>`;
    })
    .join('');
  const privacy = lead.privacyText
    ? `<p class="muted" style="font-size:12px">${escapeHtml(lead.privacyText)} <a href="${escapeAttr(localize(safeHref(lead.privacyHref) || '/privacy-policy'))}">Privacy Policy</a>.</p>`
    : '';
  return `<div class="hf-lead-modal" id="hf-lead-modal" hidden><div class="hf-lead-backdrop" data-close-lead-modal></div><div class="hf-lead-dialog" role="dialog" aria-modal="true" aria-labelledby="hf-lead-title"><button type="button" class="hf-lead-close" aria-label="Close" data-close-lead-modal>×</button>${lead.eyebrow ? `<p class="eyebrow">${escapeHtml(lead.eyebrow)}</p>` : ''}<h2 id="hf-lead-title">${escapeHtml(lead.title)}</h2><form class="hf-form hf-lead-form" method="post" action="/api/hff/forms/lead" data-success-message="${escapeAttr(lead.successMessage)}"><input type="hidden" name="inquiry_type" value="lead"><input type="hidden" name="lead_source" value=""><div class="form-grid">${fields}</div><button class="btn" type="submit">${escapeHtml(lead.submitLabel)}</button>${privacy}<div data-hff-status role="status"></div></form></div></div>`;
}

function whatsappHtml(site: SitePayload, localize: (href: string) => string): string {
  const source = site.whatsappFloat ?? site.whatsapp;
  if (!source || source.enabled === false || !Array.isArray(source.items) || source.items.length === 0) return '';
  const label = 'label' in source && source.label ? source.label : 'WhatsApp';
  const items = source.items
    .map((item) => `<a class="hf-whatsapp-link" href="${escapeAttr(localize(safeHref(item.href) || '/contact'))}" target="_blank" rel="noopener">${escapeHtml(item.label)}</a>`)
    .join('');
  return `<div class="hf-whatsapp" id="hf-whatsapp"><button type="button" class="hf-whatsapp-toggle" aria-expanded="false" aria-label="${escapeAttr(label)}"><span aria-hidden="true">WA</span></button><div class="hf-whatsapp-menu">${items}</div></div>`;
}

function cookieBannerHtml(site: SitePayload, localize: (href: string) => string): string {
  const banner = site.cookieBanner;
  if (!banner) return '';
  return `<div class="hf-cookie-banner" id="hf-cookie-banner" hidden><p>${escapeHtml(banner.text)} <a href="${escapeAttr(localize(safeHref(banner.policyHref) || '/cookie-policy'))}">${escapeHtml(banner.policyLabel)}</a> · <a href="${escapeAttr(localize(safeHref(banner.privacyHref) || '/privacy-policy'))}">${escapeHtml(banner.privacyLabel)}</a></p><div class="hf-cookie-actions"><button type="button" class="btn btn-outline btn-sm" data-cookie-action="reject">${escapeHtml(banner.rejectLabel)}</button><button type="button" class="btn btn-sm" data-cookie-action="accept">${escapeHtml(banner.acceptLabel)}</button><a class="hf-cookie-settings" href="${escapeAttr(localize(safeHref(banner.settingsHref) || '/cookie-settings'))}">${escapeHtml(banner.settingsLabel)}</a></div></div>`;
}

function escapeInlineStyle(value: string): string {
  return value.replace(/<\/style/gi, '<\\/style');
}

function escapeInlineScript(value: string): string {
  return value.replace(/<\/script/gi, '<\\/script');
}

function matchingCustomCodeRule(rules: SitePayload['customCode'], path: string): { prefix: string; css?: string; js?: string } | undefined {
  let best: { prefix: string; css?: string; js?: string } | undefined;
  for (const rule of rules ?? []) {
    if (!rule || typeof rule.prefix !== 'string' || !rule.prefix.startsWith('/') || rule.prefix.startsWith('//')) continue;
    const prefix = rule.prefix;
    const matches = path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`);
    if (!matches) continue;
    if (!best || prefix.length > best.prefix.length) best = rule;
  }
  return best;
}

function translationScripts(site: SitePayload, locale: string): string {
  const config = site.translation;
  if (!config || config.enabled !== true) return '';
  if (!config.token || !config.senseId) return '';
  if (translationTargetLang(locale) === 'en') return '';
  const payload = {
    token: config.token,
    senseId: config.senseId,
    lang: locale,
    fingerprint: config.fingerprint || 'common'
  };
  const serialized = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `<script>window.__E2C_I18N__=${serialized};</script>
    <script src="/laker-translation.iife.js?v=${escapeAttr(FRAMEWORK_VERSION)}" defer></script>
    <script src="/hf-translation.js?v=${escapeAttr(FRAMEWORK_VERSION)}" defer></script>`;
}

function resourceHints(
  blocks: Array<{ type?: string; props?: Record<string, unknown> }>,
  heroImage: string,
  showTranslation: boolean,
  selfOrigin: string
): string {
  const origins = new Set<string>();
  const addOrigin = (raw: string) => {
    if (!raw) return;
    try {
      const url = new URL(raw);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && url.origin !== selfOrigin) origins.add(url.origin);
    } catch {
      // relative paths are already served from this origin
    }
  };
  if (heroImage) addOrigin(heroImage);
  const scan = (value: unknown, depth = 0) => {
    if (depth > 5 || origins.size >= 3) return;
    if (Array.isArray(value)) {
      for (const item of value) scan(item, depth + 1);
      return;
    }
    if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        if ((key === 'image' || key === 'src' || key === 'poster' || key === 'video') && typeof item === 'string') addOrigin(item);
        else if (item && typeof item === 'object') scan(item, depth + 1);
      }
    }
  };
  scan(blocks);
  const hints: string[] = [];
  if (heroImage) {
    hints.push(`<link rel="preload" as="image" href="${escapeAttr(heroImage)}" fetchpriority="high">`);
  }
  for (const origin of origins) {
    hints.push(`<link rel="preconnect" href="${escapeAttr(origin)}">`);
    hints.push(`<link rel="dns-prefetch" href="${escapeAttr(origin)}">`);
  }
  if (showTranslation) {
    hints.push('<link rel="preconnect" href="https://api.hottol.com" crossorigin>');
    hints.push('<link rel="dns-prefetch" href="https://api.hottol.com">');
    hints.push(`<link rel="preload" as="script" href="/laker-translation.iife.js?v=${escapeAttr(FRAMEWORK_VERSION)}">`);
    hints.push(`<link rel="preload" as="script" href="/hf-translation.js?v=${escapeAttr(FRAMEWORK_VERSION)}">`);
  }
  hints.push(`<link rel="preload" as="script" href="/hf-client.js?v=${escapeAttr(FRAMEWORK_VERSION)}">`);
  return hints.join('\n    ');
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
  const heroImage = heroImageForBlocks(blocks);
  const showClientTranslation =
    input.includeTranslationClient !== false &&
    site.translation?.enabled === true &&
    translationTargetLang(locale) !== 'en';
  const hints = resourceHints(blocks, heroImage, showClientTranslation, input.origin);
  const translation = showClientTranslation ? translationScripts(site, locale) : '';
  const speculationRules = JSON.stringify({
    prefetch: [
      {
        source: 'document',
        where: {
          and: [
            { href_matches: '/*' },
            { not: { href_matches: '/api/*' } },
            { not: { href_matches: '/account*' } },
            { not: { href_matches: '/login*' } },
            { not: { href_matches: '/logout*' } },
            { not: { href_matches: '/cookie-settings*' } }
          ]
        },
        eagerness: 'moderate'
      }
    ]
  });
  const isHeroFirst = blocks.some((block) => ['hero', 'media_hero', 'prose', 'cookie_settings', 'product_detail', 'brand_detail'].includes(block?.type));
  const pageTitle = !isHeroFirst && content.title ? `<h1 class="page-title">${escapeHtml(content.title)}</h1>` : '';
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
  const leadModal = leadModalHtml(site, localize);
  const whatsapp = whatsappHtml(site, localize);
  const cookieBanner = cookieBannerHtml(site, localize);
  const prefixRule = matchingCustomCodeRule(site.customCode, input.path || '/');
  const customStyles: string[] = [];
  if (prefixRule?.css) {
    customStyles.push(`<style data-hf-custom-css="prefix:${escapeAttr(prefixRule.prefix)}">${escapeInlineStyle(prefixRule.css)}</style>`);
  }
  if (content.customCss) {
    customStyles.push(`<style data-hf-custom-css="page">${escapeInlineStyle(content.customCss)}</style>`);
  }
  const customScripts: string[] = [];
  if (typeof site.customJs === 'string' && site.customJs.trim()) {
    customScripts.push(`<script data-hf-custom-js="site">${escapeInlineScript(site.customJs)}</script>`);
  }
  if (prefixRule?.js) {
    customScripts.push(`<script data-hf-custom-js="prefix:${escapeAttr(prefixRule.prefix)}">${escapeInlineScript(prefixRule.js)}</script>`);
  }
  if (content.customJs) {
    customScripts.push(`<script data-hf-custom-js="page">${escapeInlineScript(content.customJs)}</script>`);
  }
  const externalLoginPathRaw = String(site.capabilities?.auth?.loginPath || '');
  const externalLoginPath = /^(https?:)?\/\//i.test(externalLoginPathRaw) ? externalLoginPathRaw : '';
  return `<!DOCTYPE html>
<html lang="${escapeAttr(locale)}" dir="${dir}"${externalLoginPath ? ` data-login-path="${escapeAttr(externalLoginPath)}"` : ''}>
  <head>
    <meta charset="utf-8">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=${escapeAttr(FRAMEWORK_VERSION)}">
    ${hints}
    ${head}
    <meta name="generator" content="${FRAMEWORK_NAME} ${FRAMEWORK_VERSION}">
    <style>${themeCss}</style>
    ${customStyles.join('\n    ')}
    <script type="speculationrules">${speculationRules}</script>
  </head>
  <body data-site="${escapeAttr(site.key)}"${showClientTranslation ? ' class="hf-translating"' : ''}>
    <div class="hf-route-progress" aria-hidden="true"></div>
    ${header}
    ${banner}
    <main class="site-main" id="main">
      <article class="site-article">${bodyHtml}</article>
    </main>
    ${footerHtml(site, localize)}
    ${whatsapp}
    ${leadModal}
    ${cookieBanner}
    <script src="/hf-client.js?v=${escapeAttr(FRAMEWORK_VERSION)}" defer></script>
    ${customScripts.join('\n    ')}
    ${translation}
  </body>
</html>`;
}
