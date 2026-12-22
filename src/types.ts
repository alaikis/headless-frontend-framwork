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

export interface BlockVariantStyle {
  class?: string;
  layout?: string;
}

export interface BlockSchemaEntry {
  variants?: Record<string, string | BlockVariantStyle>;
  sectionStyles?: Record<string, string>;
  layoutClasses?: Record<string, string>;
}

export type BlockSchemaConfig = Record<string, BlockSchemaEntry>;

export interface SiteTranslationConfig {
  enabled: boolean;
  token: string;
  senseId: string;
  fingerprint?: string;
}

export interface CapabilitiesConfig {
  forms?: { enabled?: boolean; submitPath?: string };
  auth?: { enabled?: boolean; loginPath?: string; logoutPath?: string; accountPath?: string; cookieName?: string };
  commerce?: { enabled?: boolean; productsPath?: string; cartPath?: string; checkoutPath?: string };
}

export interface LeadModalField {
  name: string;
  label: string;
  type: string;
  required: boolean;
  placeholder: string;
}

export interface LeadModalConfig {
  eyebrow: string;
  title: string;
  submitLabel: string;
  successMessage: string;
  privacyText: string;
  privacyHref: string;
  fields: LeadModalField[];
}

export interface CookieBannerConfig {
  text: string;
  policyLabel: string;
  policyHref: string;
  privacyLabel: string;
  privacyHref: string;
  rejectLabel: string;
  acceptLabel: string;
  settingsLabel: string;
  settingsHref: string;
}

export interface WhatsAppFloatConfig {
  enabled: boolean;
  label: string;
  items: Array<{ label: string; href: string }>;
}

export interface SitePayload {
  key: string;
  name: string;
  defaultLocale: string;
  locales?: LocaleInfo[];
  seo?: SeoConfig;
  theme?: ThemeConfig;
  blockSchema?: BlockSchemaConfig;
  translation?: SiteTranslationConfig;
  whatsapp?: { enabled: boolean; items: Array<{ label: string; href: string }> };
  leadModal?: LeadModalConfig;
  cookieBanner?: CookieBannerConfig;
  whatsappFloat?: WhatsAppFloatConfig;
  customJs?: string;
  customCode?: Array<{ prefix: string; css?: string; js?: string }>;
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
  customCss?: string;
  customJs?: string;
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
  TRANSLATION_API_TOKEN?: string;
  TRANSLATION_API_URL?: string;
  TRANSLATION_SENSE_ID?: string;
  TRANSLATION_FINGERPRINT?: string;
  TRANSLATION_CACHE_TTL?: string;
  TRANSLATION_TIMEOUT_MS?: string;
  TRANSLATION_SSR_ENABLED?: string;
  AI?: { run?: (model: string, input: unknown) => Promise<unknown> };
  HEADLESS_API?: { fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> };
}
