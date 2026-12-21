import type { LocaleInfo } from './types';

export interface LocaleDetection {
  locale: string;
  path: string;
  localized: boolean;
}

export function normalizeLocaleTag(raw: string): string {
  return raw.trim().replace(/_/g, '-');
}

export function supportedLocaleCodes(locales: LocaleInfo[] | undefined, defaultLocale: string): string[] {
  const codes = (locales ?? []).map((item) => normalizeLocaleTag(item.code)).filter(Boolean);
  return codes.length > 0 ? Array.from(new Set(codes)) : [normalizeLocaleTag(defaultLocale || 'en')];
}

function matchLocale(candidate: string, supported: string[]): string | null {
  const normalized = normalizeLocaleTag(candidate).toLowerCase();
  for (const code of supported) {
    if (code.toLowerCase() === normalized) return code;
  }
  const base = normalized.split('-')[0];
  for (const code of supported) {
    if (code.toLowerCase().split('-')[0] === base) return code;
  }
  return null;
}

export function negotiateLocale(
  acceptLanguage: string | null | undefined,
  supported: string[],
  defaultLocale: string
): string {
  const fallback = matchLocale(defaultLocale, supported) ?? supported[0] ?? normalizeLocaleTag(defaultLocale);
  if (!acceptLanguage) return fallback;
  const parsed = acceptLanguage
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      let q = 1;
      for (const param of params) {
        const [key, value] = param.trim().split('=');
        if (key === 'q') {
          const parsedQ = Number.parseFloat(value);
          if (Number.isFinite(parsedQ)) q = parsedQ;
        }
      }
      return { tag: normalizeLocaleTag(tag || ''), q };
    })
    .filter((entry) => entry.tag)
    .sort((a, b) => b.q - a.q);
  for (const entry of parsed) {
    const matched = matchLocale(entry.tag, supported);
    if (matched) return matched;
  }
  return fallback;
}

export function readCookie(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return rest.join('=');
      }
    }
  }
  return null;
}

export function detectLocaleFromRequest(input: {
  pathname: string;
  searchParams: URLSearchParams;
  cookieHeader?: string | null;
  acceptLanguage?: string | null;
  supported: string[];
  defaultLocale: string;
}): LocaleDetection {
  const defaultCode = matchLocale(input.defaultLocale, input.supported) ?? input.supported[0] ?? normalizeLocaleTag(input.defaultLocale);
  const segments = input.pathname.split('/').filter(Boolean);
  const first = segments[0] ?? '';
  const pathPrefixLocale = matchLocale(first, input.supported);
  if (pathPrefixLocale) {
    const rest = segments.length > 1 ? '/' + segments.slice(1).join('/') : '/';
    const normalizedPath = input.pathname.endsWith('/') && rest !== '/' ? rest + '/' : rest;
    return { locale: pathPrefixLocale, path: normalizedPath || '/', localized: true };
  }
  const queryLocale = input.searchParams.get('lang') ?? input.searchParams.get('locale');
  if (queryLocale) {
    const matched = matchLocale(queryLocale, input.supported);
    if (matched) return { locale: matched, path: input.pathname || '/', localized: false };
  }
  const cookieLocale = readCookie(input.cookieHeader, 'hff_locale');
  if (cookieLocale) {
    const matched = matchLocale(cookieLocale, input.supported);
    if (matched) return { locale: matched, path: input.pathname || '/', localized: false };
  }
  const negotiated = negotiateLocale(input.acceptLanguage, input.supported, defaultCode);
  return { locale: negotiated, path: input.pathname || '/', localized: false };
}

export function localizePath(path: string, locale: string, defaultLocale: string, supported?: string[]): string {
  if (!path.startsWith('/')) return path;
  const defaultCode = supported ? matchLocale(defaultLocale, supported) ?? defaultLocale : defaultLocale;
  const normalizedDefault = normalizeLocaleTag(defaultCode);
  const normalizedLocale = normalizeLocaleTag(locale);
  if (normalizedLocale === normalizedDefault) return path;
  if (supported) {
    const first = path.split('/').filter(Boolean)[0] ?? '';
    if (matchLocale(first, supported)) return path;
  }
  return path === '/' ? `/${normalizedLocale}` : `/${normalizedLocale}${path}`;
}

export function localizeHref(
  href: string,
  locale: string,
  defaultLocale: string,
  supported?: string[]
): string {
  if (!href || typeof href !== 'string') return '';
  if (
    href.startsWith('#') ||
    href.startsWith('//') ||
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:') ||
    href.startsWith('/api/') ||
    href.startsWith('/.well-known/')
  ) {
    return href;
  }
  if (href.startsWith('/')) return localizePath(href.split(/[?#]/)[0], locale, defaultLocale, supported) + (href.match(/[?#].*$/)?.[0] ?? '');
  return href;
}
