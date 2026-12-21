export interface LocaleInfo {
  code: string;
  label?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
}

export interface SeoConfig {
  titleTemplate?: string;
  defaultTitle?: string;
  description?: string;
  keywords?: string[];
  ogImage?: string;
  logo?: string;
  sameAs?: string[];
  twitterHandle?: string;
  themeColor?: string;
  robots?: string;
  organizationName?: string;
  organizationType?: string;
}

export interface NavigationItem {
  label: string;
  href: string;
  children?: NavigationItem[];
}

export interface HeaderLink {
  label: string;
  href: string;
  variant?: string;
}

export interface HeaderNavItem {
  label: string;
  href: string;
  children?: HeaderLink[];
}

export interface SiteHeader {
  logo?: string;
  logoHref?: string;
  utilityLinks?: HeaderLink[];
  navigation?: HeaderNavItem[];
  cta?: HeaderLink;
  secondaryCta?: HeaderLink;
  showLanguage?: boolean;
  menuStyle?: string;
}

export interface FooterColumn {
  title?: string;
  heading?: string;
  links: HeaderLink[];
}

export interface FooterConfig {
  brand?: string;
  description?: string;
  columns?: FooterColumn[];
  links?: HeaderLink[];
  copyright?: string;
  note?: string;
  ctaPrimary?: HeaderLink;
  ctaSecondary?: HeaderLink;
}

export interface AsoConfig {
  appName?: string;
  iosAppId?: string;
  androidPackage?: string;
  deepLinkScheme?: string;
  storeUrls?: { ios?: string; android?: string };
  smartBanner?: {
    enabled?: boolean;
    title?: string;
    rating?: number;
    reviews?: number;
    price?: string;
  };
  manifest?: Record<string, unknown>;
  appleAppSiteAssociation?: Record<string, unknown>;
  androidAssetLinks?: unknown[];
}

export interface ThemeConfig {
  tokens?: Record<string, string | number>;
  css?: string;
}

export interface CapabilitiesConfig {
  forms?: { enabled?: boolean; submitPath?: string };
  auth?: { enabled?: boolean; loginPath?: string; logoutPath?: string; accountPath?: string; cookieName?: string };
  commerce?: { enabled?: boolean; productsPath?: string; cartPath?: string; checkoutPath?: string };
}

export interface SitePayload {
  key: string;
  name: string;
  defaultLocale: string;
  locales?: LocaleInfo[];
  seo?: SeoConfig;
  theme?: ThemeConfig;
  header?: SiteHeader;
  navigation?: NavigationItem[];
  footer?: FooterConfig;
  aso?: AsoConfig;
  capabilities?: CapabilitiesConfig;
}

export interface SiteResponse {
  specVersion?: string;
  site: SitePayload;
}

export interface RouteEntry {
  path: string;
  title?: string;
  type?: string;
  ref?: string;
  description?: string;
  noIndex?: boolean;
  changefreq?: string;
  priority?: number;
  lastmod?: string;
  alternates?: { locale: string; path: string }[];
}

export interface RoutesResponse {
  routes: RouteEntry[];
}

export interface SeoOverride {
  title?: string;
  description?: string;
  canonical?: string;
  noIndex?: boolean;
  robots?: string;
  ogImage?: string;
  ogType?: string;
  twitterCard?: string;
  keywords?: string[];
  jsonLd?: unknown[];
}

export interface Block {
  id?: string;
  type: string;
  props?: Record<string, unknown>;
  children?: Block[];
}

export interface ContentBody {
  blocks?: Block[];
  content?: Block[];
}

export interface ContentResponse {
  path?: string;
  locale?: string;
  title?: string;
  description?: string;
  excerpt?: string;
  seo?: SeoOverride;
  body?: ContentBody | Block[];
  publishedAt?: string;
  updatedAt?: string;
  jsonLd?: unknown[];
  alternates?: { locale: string; path: string }[];
}

export interface SearchItem {
  title: string;
  url: string;
  excerpt?: string;
}

export interface SearchResponse {
  items?: SearchItem[];
  total?: number;
}

export interface HeadlessEnvelope<T> {
  code?: number;
  msg?: string;
  data?: T;
  [key: string]: unknown;
}

export interface Env {
  HEADLESS_API_ORIGIN: string;
  HEADLESS_SITE?: string;
  HEADLESS_SPEC_VERSION?: string;
  PUBLIC_ORIGIN?: string;
  SEO_INDEXING?: string;
  HEADLESS_CACHE_TTL?: string;
  HEADLESS_TIMEOUT_MS?: string;
  HEADLESS_LLMS_FULL_MAX_ROUTES?: string;
}
