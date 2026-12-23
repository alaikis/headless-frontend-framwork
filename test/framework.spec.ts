import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { clearHeadlessCache } from '../src/client';
import { resolvePageTitle } from '../src/seo';
import { buildThemeCss } from '../src/theme';
import type { Env, SitePayload, ContentResponse, RouteEntry } from '../src/types';

const ROOT = resolve(__dirname, '..');
const CURRENT_VERSION = readFileSync(resolve(ROOT, 'VERSION'), 'utf8').trim();

const baseSite: SitePayload = {
  key: 'demo',
  name: 'Demo Store',
  defaultLocale: 'en',
  locales: [
    { code: 'en', label: 'English' },
    { code: 'zh', label: '中文' }
  ],
  seo: {
    titleTemplate: '{title} · Demo Store',
    defaultTitle: 'Demo Store',
    description: 'Demo store description',
    keywords: ['demo', 'store'],
    ogImage: 'https://cdn.example.com/og.jpg',
    logo: '/logo.png',
    themeColor: '#00b96b',
    sameAs: ['https://x.com/demo'],
    twitterHandle: '@demo'
  },
  theme: {
    tokens: {
      '--hf-color-brand': '#00b96b',
      '--hf-color-text': '#111111',
      '--hf-font': 'Inter, sans-serif',
      'bad-token': 'red',
      '--hf-evil': 'red; background:url(x)'
    }
  },
  navigation: [
    { label: 'Home', href: '/' },
    { label: 'About', href: '/about' },
    { label: 'Shop', href: '/shop' }
  ],
  footer: {
    columns: [{ title: 'Company', links: [{ label: 'About', href: '/about' }] }],
    copyright: '© Demo Store',
    note: 'Demo note'
  },
  aso: {
    appName: 'Demo App',
    iosAppId: '123456789',
    androidPackage: 'com.example.demo',
    deepLinkScheme: 'demoapp',
    storeUrls: { ios: 'https://apps.apple.com/app/id123456789', android: 'https://play.google.com/store/apps/details?id=com.example.demo' },
    smartBanner: { enabled: true, title: 'Get Demo App', rating: 4.8, reviews: 1200, price: 'Free' },
    manifest: { icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png' }] },
    appleAppSiteAssociation: { applinks: { details: [{ appIDs: ['TEAM.com.example.demo'], components: [{ '/': '/*' }] }] } },
    androidAssetLinks: [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.example.demo' } }]
  }
};

const routes: RouteEntry[] = [
  { path: '/', title: 'Home', changefreq: 'daily', priority: 1.0 },
  { path: '/about', title: 'About', description: 'About demo', changefreq: 'monthly', priority: 0.8 },
  { path: '/private', title: 'Private', noIndex: true },
  { path: '/shop', title: 'Shop', changefreq: 'weekly', priority: 0.9 }
];

const homeContent: ContentResponse = {
  path: '/',
  title: 'Welcome',
  description: 'Home description',
  publishedAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-02-01T00:00:00Z',
  body: {
    blocks: [
      {
        type: 'hero',
        props: {
          eyebrow: 'New season',
          title: 'Build <b>fast</b> sites',
          subtitle: 'Headless loading framework',
          image: 'https://cdn.example.com/hero.jpg',
          actions: [
            { label: 'Get started', href: '/about' },
            { label: 'Unsafe', href: 'javascript:alert(1)' }
          ]
        }
      },
      {
        type: 'features',
        props: {
          title: 'Why us',
          columns: 2,
          items: [{ title: 'SEO', text: 'Server rendered' }, { title: 'GEO', text: 'LLMs ready' }]
        }
      },
      {
        type: 'faq',
        props: {
          title: 'FAQ',
          items: [{ question: 'Is it fast?', answer: 'Yes, cached at edge.' }]
        }
      },
      { type: 'cta', props: { title: 'Start today', text: 'Deploy anywhere', actions: [{ label: 'Contact', href: '/about' }] } },
      { type: 'mystery_block', props: { title: 'ignored' } }
    ]
  }
};

const aboutContent: ContentResponse = {
  path: '/about',
  title: 'About us',
  description: 'About description',
  body: {
    blocks: [
      { type: 'rich_text', props: { title: 'Our story', body: 'First paragraph.\n\nSecond paragraph.' } },
      {
        type: 'image_text',
        props: {
          title: 'Built for teams',
          text: 'Composable frontend.',
          image: '/img/team.png',
          imagePosition: 'right',
          actions: [{ label: 'Contact', href: '/contact', style: 'secondary' }]
        }
      },
      {
        type: 'cards',
        props: {
          title: 'Links',
          items: [{ title: 'Shop', text: 'Browse products', href: '/shop', image: '/img/shop.png' }]
        }
      },
      {
        type: 'gallery',
        props: {
          title: 'Gallery',
          columns: 2,
          items: [{ image: '/img/a.jpg', caption: 'First', href: '/shop' }, { image: '/img/b.jpg', caption: 'Second' }]
        }
      }
    ]
  }
};

const privateContent: ContentResponse = {
  path: '/private',
  title: 'Private page',
  seo: { noIndex: true },
  body: { blocks: [{ type: 'rich_text', props: { body: 'Hidden.' } }] }
};

const shopContent: ContentResponse = {
  path: '/shop',
  title: 'Shop',
  body: { blocks: [{ type: 'rich_text', props: { body: 'Shop content.' } }] }
};

function makeFetch(options: { calls?: Map<string, number>; failContent?: boolean; sitePatch?: Partial<SitePayload>; contentByPath?: Record<string, ContentResponse> } = {}) {
  const calls = options.calls ?? new Map<string, number>();
  const fetchImpl: typeof fetch = async (input) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    const endpoint = (url.pathname.split('/api/headless/v1')[1] || '').replace(/^\//, '');
    const site = url.searchParams.get('site') || '';
    const locale = url.searchParams.get('locale') || '';
    const key = `${endpoint}|${site}|${locale}|${url.searchParams.get('path') || url.searchParams.get('q') || ''}`;
    calls.set(key, (calls.get(key) ?? 0) + 1);
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify({ code: 0, msg: 'ok', data }), { status, headers: { 'content-type': 'application/json' } });
    if (endpoint === 'site') {
      const localized = locale === 'zh'
        ? { ...baseSite, name: '婕旂ず鍟嗗簵', navigation: [{ label: '棣栭〉', href: '/' }, { label: '鍏充簬', href: '/about' }, { label: '鍟嗗簵', href: '/shop' }] }
        : baseSite;
      return json({ specVersion: '1.0', site: { ...localized, ...(options.sitePatch ?? {}) } });
    }
    if (endpoint === 'routes') {
      return json({ routes: routes.map((route) => route.path === '/about' && locale === 'zh' ? { ...route, title: '鍏充簬' } : route) });
    }
    if (endpoint === 'content') {
      if (options.failContent) return json({ error: 'backend down' }, 500);
      const path = url.searchParams.get('path') || '/';
      if (options.contentByPath && options.contentByPath[path]) return json(options.contentByPath[path]);
      if (locale === 'zh' && path === '/about') {
        return json({ ...aboutContent, title: '关于我们', body: { blocks: [{ type: 'rich_text', props: { title: '我们的故事', body: '中文内容。' } }, { type: 'cards', props: { items: [{ title: '商店', href: '/shop' }] } }] } });
      }
      if (path === '/') return json(homeContent);
      if (path === '/about') return json(aboutContent);
      if (path === '/private') return json(privateContent);
      if (path === '/shop') return json(shopContent);
      return json({ error: 'not found' }, 404);
    }
    if (endpoint === 'search') {
      const q = url.searchParams.get('q') || '';
      return json({
        items: [{ title: `Result for ${q}`, url: '/about', excerpt: 'Matching result' }],
        total: 1
      });
    }
    if (endpoint === 'forms/contact') {
      return json({ submitted: true, id: 'f-1' });
    }
    if (endpoint === 'auth/login') {
      return json({ token: 'token-123', user: { email: 'demo@example.com' } });
    }
    if (endpoint.startsWith('commerce/')) {
      return json({ items: [], ok: true });
    }
    return json({ error: 'unknown endpoint' }, 404);
  };
  return { fetchImpl, calls };
}

const env: Env = {
  HEADLESS_API_ORIGIN: 'https://api.example.com',
  HEADLESS_SITE: 'demo',
  HEADLESS_SPEC_VERSION: '1.0',
  PUBLIC_ORIGIN: 'https://site.example.com',
  SEO_INDEXING: 'true',
  HEADLESS_CACHE_TTL: '60',
  HEADLESS_TIMEOUT_MS: '3000',
  HEADLESS_LLMS_FULL_MAX_ROUTES: '10'
};

describe('headless frontend framework', () => {
  beforeEach(() => clearHeadlessCache());

  it('renders SSR home with SEO, GEO, ASO and safe block HTML', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const res = await app.request('/', {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('<html lang="en" dir="ltr">');
    expect(html).toContain('<title>Welcome · Demo Store</title>');
    expect(html).toContain('content="Home description"');
    expect(html).toContain('rel="canonical" href="https://site.example.com/"');
    expect(html).toContain('hreflang="en" href="https://site.example.com/"');
    expect(html).toContain('hreflang="zh" href="https://site.example.com/zh"');
    expect(html).toContain('hreflang="x-default"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('name="twitter:card"');
    expect(html).toContain('application/ld+json');
    expect(html).toContain('"@type":"Organization"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('"@type":"MobileApplication"');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).toContain('name="apple-itunes-app"');
    expect(html).toContain('name="google-play-app"');
    expect(html).toContain('property="al:ios:url"');
    expect(html).toContain('property="al:android:package"');
    expect(html).toContain('rel="manifest" href="/app.webmanifest"');
    expect(html).toContain('<!-- unsupported block: mystery_block -->');
    expect(html).toContain('Build &lt;b&gt;fast&lt;/b&gt; sites');
    expect(html).not.toContain('<b>fast</b>');
    expect(html).not.toContain('javascript:alert');
    expect(html).toContain('--hf-color-brand:#00b96b');
    expect(html).toContain('--hf-font:Inter, sans-serif');
    expect(html).not.toContain('--hf-evil');
    expect(html).toContain('class="hf-app-banner"');
    expect(html).toContain('Get Demo App');
    expect(res.headers.get('x-headless-framework')).toBe(CURRENT_VERSION);
  });

  it('localizes locale-prefixed paths and links', async () => {
    const calls = new Map<string, number>();
    const { fetchImpl } = makeFetch({ calls });
    const app = createApp({ fetchImpl });
    const res = await app.request('/zh/about', {}, env);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<html lang="zh" dir="ltr">');
    expect(html).toContain('<title>关于我们 · Demo Store</title>');
    expect(html).toContain('rel="canonical" href="https://site.example.com/zh/about"');
    expect(html).toContain('href="/zh/shop"');
    expect(html).toContain('中文内容');
    expect(html).toContain('我们的故事');
    expect(html).toContain('关于我们');
    expect(calls.get('site|demo||') ?? 0).toBeGreaterThanOrEqual(1);
    expect(calls.get('site|demo|zh|') ?? 0).toBe(1);
    expect(calls.get('content|demo|zh|/about') ?? 0).toBe(1);
  });

  it('returns localized 404 page with noindex and shell for missing content', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const res = await app.request('/missing', {}, env);
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const html = await res.text();
    expect(html).toContain('noindex, nofollow');
    expect(html).toContain('Page not found');
    expect(html).toContain('Demo Store');
  });

  it('serves sitemap with localized alternates and excludes noIndex routes', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const res = await app.request('/sitemap.xml', {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/xml');
    const xml = await res.text();
    expect(xml).toContain('<loc>https://site.example.com/</loc>');
    expect(xml).toContain('<loc>https://site.example.com/zh/about</loc>');
    expect(xml).toContain('hreflang="zh"');
    expect(xml).not.toContain('/private');
  });

  it('serves robots.txt respecting SEO_INDEXING', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const ok = await (await app.request('/robots.txt', {}, env)).text();
    expect(ok).toContain('Allow: /');
    expect(ok).toContain('Sitemap: https://site.example.com/sitemap.xml');
    const noIndexEnv = { ...env, SEO_INDEXING: 'false' };
    const blocked = await (await app.request('/robots.txt', {}, noIndexEnv)).text();
    expect(blocked).toContain('Disallow: /');
    const homeBlocked = await app.request('/', {}, noIndexEnv);
    const html = await homeBlocked.text();
    expect(html).toContain('noindex, nofollow');
  });

  it('serves llms.txt and llms-full.txt for GEO', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const llms = await (await app.request('/llms.txt', {}, env)).text();
    expect(llms).toContain('# Demo Store');
    expect(llms).toContain('- [Home](https://site.example.com/)');
    expect(llms).toContain('About demo');
    const full = await (await app.request('/llms-full.txt', {}, env)).text();
    expect(full).toContain('## Content');
    expect(full).toContain('Build <b>fast</b> sites');
    expect(full).toContain('Is it fast?');
  });

  it('serves ASO manifest and association files', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const manifestRes = await app.request('/app.webmanifest', {}, env);
    expect(manifestRes.status).toBe(200);
    const manifest = await manifestRes.json() as Record<string, unknown>;
    expect(manifest.name).toBe('Demo App');
    expect(manifest.theme_color).toBe('#00b96b');
    const aasaRes = await app.request('/.well-known/apple-app-site-association', {}, env);
    expect(aasaRes.status).toBe(200);
    const aasa = await aasaRes.json() as Record<string, unknown>;
    expect(aasa.applinks).toBeTruthy();
    const linksRes = await app.request('/.well-known/assetlinks.json', {}, env);
    expect(linksRes.status).toBe(200);
    const links = await linksRes.json() as unknown[];
    expect(Array.isArray(links)).toBe(true);
  });

  it('renders search results via optional backend search API with noindex', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const res = await app.request('/search?q=demo', {}, env);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Result for demo');
    expect(html).toContain('noindex, nofollow');
    expect(html).toContain('action="/search"');
  });

  it('caches headless responses and supports error handling', async () => {
    const calls = new Map<string, number>();
    const { fetchImpl } = makeFetch({ calls });
    const app = createApp({ fetchImpl });
    await app.request('/', {}, env);
    await app.request('/', {}, env);
    expect(calls.get('site|demo||') ?? 0).toBe(1);
    expect(calls.get('routes|demo|en|') ?? 0).toBe(1);
    expect(calls.get('content|demo|en|/') ?? 0).toBe(1);

    clearHeadlessCache();
    const failing = makeFetch({ failContent: true });
    const failingApp = createApp({ fetchImpl: failing.fetchImpl });
    const res = await failingApp.request('/about', {}, env);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toContain('Service unavailable');
  });

  it('serves health and validates required env', async () => {
    const app = createApp({ fetchImpl: makeFetch().fetchImpl });
    const health = await app.request('/health', {}, env);
    expect(health.status).toBe(200);
    const body = await health.json() as Record<string, unknown>;
    expect(body.version).toBe(CURRENT_VERSION);
    expect(body.specVersion).toBe('1.0');
    const bad = await app.request('/', {}, { HEADLESS_API_ORIGIN: '' });
    expect(bad.status).toBe(502);
  });

  it('renders form blocks and proxies form and auth capability submissions', async () => {
    const formContent: ContentResponse = {
      path: '/contact',
      title: 'Contact',
      body: {
        blocks: [
          {
            type: 'form',
            props: {
              title: 'Contact us',
              formKey: 'contact',
              fields: [
                { name: 'email', label: 'Email', type: 'email', required: true },
                { name: 'message', label: 'Message', type: 'textarea', required: true }
              ],
              submitLabel: 'Send'
            }
          }
        ]
      }
    };
    const base = makeFetch();
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/content') && url.searchParams.get('path') === '/contact') {
        return new Response(JSON.stringify({ code: 0, msg: 'ok', data: formContent }), { headers: { 'content-type': 'application/json' } });
      }
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const page = await app.request('/contact', {}, env);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('class="hf-form form-grid"');
    expect(html).toContain('action="/api/hff/forms/contact"');
    expect(html).toContain('name="email"');

    const submit = await app.request('/api/hff/forms/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json', referer: 'https://site.example.com/contact' },
      body: 'email=a%40b.com&message=hi'
    }, env);
    expect(submit.status).toBe(200);
    expect(await submit.json()).toMatchObject({ ok: true, id: 'f-1' });

    const login = await app.request('/api/hff/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com', password: 'secret12' })
    }, env);
    expect(login.status).toBe(303);
    expect(login.headers.get('location')).toBe('/account');
    expect(login.headers.get('set-cookie')).toContain('hff_auth=token-123');

    const commerce = await app.request('/api/hff/commerce/products', {}, env);
    expect(commerce.status).toBe(200);
    const commerceBody = await commerce.json() as { code?: number; data?: { ok?: boolean } };
    expect(commerceBody.code).toBe(0);
    expect(commerceBody.data?.ok).toBe(true);
  });

  it('resolves the site from the request host on custom domains', async () => {
    const base = makeFetch();
    const seen: string[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      seen.push(url.toString());
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const res = await app.request('https://xuanye.e2c-energy.com/about', {}, env);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('rel="canonical" href="https://xuanye.e2c-energy.com/about"');
    expect(html).not.toContain('https://site.example.com/about');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((url) => new URL(url).searchParams.get('host') === 'xuanye.e2c-energy.com')).toBe(true);
  });

  it('emits semantic theme tokens and legacy aliases with sanitized custom CSS', async () => {
    const base = makeFetch();
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/site')) {
        const site: SitePayload = {
          ...baseSite,
          theme: {
            tokens: {
              '--hf-color-brand': '#116dff',
              '--hf-color-brand-strong': '#0b4bb0',
              '--hf-color-accent': '#ff5a1f',
              '--hf-color-surface-2': '#f7f8fa',
              '--hf-color-surface-3': '#f0f2f5',
              '--hf-color-text-2': '#42454c',
              '--hf-color-text-3': '#6b6f80',
              '--hf-color-border': '#e5e7eb',
              '--hf-radius': '8px',
              '--hf-font': 'Wix Madefor Text, Inter, "Segoe UI", sans-serif'
            },
            css: '.hf-probe{color:#116dff}<script>alert(1)</script>'
          }
        };
        return new Response(JSON.stringify({ code: 0, msg: 'ok', data: { specVersion: '1.0', site } }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('--hf-color-brand:#116dff');
    expect(html).toContain('--hf-color-accent:#ff5a1f');
    expect(html).toContain('--hf-color-surface-2:#f7f8fa');
    expect(html).toContain('--hf-color-text-2:#42454c');
    expect(html).toContain('--brand-primary:var(--hf-color-brand)');
    expect(html).toContain('--brand:var(--hf-color-brand)');
    expect(html).toContain('--brand-strong:var(--hf-color-brand-strong)');
    expect(html).toContain('--brand-accent:var(--hf-color-accent)');
    expect(html).toContain('--surface-2:var(--hf-color-surface-2)');
    expect(html).toContain('--brand-primary-subdued:color-mix(');
    expect(html).toContain('.hf-probe{color:#116dff}');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('renders only the configured ERP logo image in the header without a text title', async () => {
    const erpLogo = 'https://www.e2c-energy.com/catalog/logo/e2835aae5f3b0a8e879b59d192f0c1f.png';
    const { fetchImpl } = makeFetch({
      sitePatch: {
        header: {
          logo: erpLogo,
          logoHref: '/',
          navigation: [{ label: 'Home', href: '/' }],
          showLanguage: true,
          menuStyle: 'dropdown'
        }
      }
    });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('class="site-brand"');
    expect(html).toContain('class="site-brand-logo"');
    expect(html).toContain(erpLogo);
    expect(html).not.toContain('class="site-brand-name"');
    expect(html).not.toContain('site-brand-mark" aria-hidden="true"');
    expect(html).toContain('.site-brand-logo{display:block;height:40px');
  });

  it('keeps the built-in mark when the header logo is not an image URL and never renders a text title', async () => {
    const { fetchImpl } = makeFetch({
      sitePatch: {
        header: { logo: 'E2C ENERGY', logoHref: '/', navigation: [{ label: 'Home', href: '/' }], showLanguage: true, menuStyle: 'dropdown' }
      }
    });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('class="site-brand-mark"');
    expect(html).not.toContain('class="site-brand-name"');
    expect(html).not.toContain('>E2C ENERGY</span>');
  });

  it('renders CMS header and footer globals with dropdown nav, utility links, CTAs and footer columns', async () => {
    const base = makeFetch();
    const site: SitePayload = {
      ...baseSite,
      header: {
        logo: 'E2C ENERGY',
        logoHref: '/',
        utilityLinks: [{ label: 'Partner Login', href: '/login' }, { label: 'Search', href: '/search' }],
        navigation: [{ label: 'Services', href: '/cooperation', children: [{ label: 'Professional Installers', href: '/cooperation/installers' }] }],
        cta: { label: 'Apply for Cooperation', href: '/cooperation' },
        secondaryCta: { label: 'Brand Partnership', href: '/partner-program/brand-apply' },
        showLanguage: true,
        menuStyle: 'dropdown'
      },
      footer: {
        brand: 'E2C Energy',
        description: 'European new energy distribution and service platform.',
        columns: [{ heading: 'Services', links: [{ label: 'Professional Installers', href: '/cooperation/installers' }] }],
        links: [{ label: 'Privacy Policy', href: '/privacy-policy' }],
        copyright: '© {year} E2C Energy. All rights reserved.',
        ctaPrimary: { label: 'Apply for Cooperation', href: '/cooperation' }
      }
    };
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/site')) {
        return new Response(JSON.stringify({ code: 0, msg: 'ok', data: { specVersion: '1.0', site } }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('class="site-brand-mark"');
    expect(html).not.toContain('site-brand-name');
    expect(html).toContain('Partner Login');
    expect(html).toContain('Professional Installers');
    expect(html).toContain('Apply for Cooperation');
    expect(html).toContain('Brand Partnership');
    expect(html).toContain('Privacy Policy');
    expect(html).toContain(`© ${new Date().getFullYear()} E2C Energy. All rights reserved.`);
    expect(html).not.toContain('{year}');
    expect(html).toContain('site-header');
    expect(html).toContain('site-nav');
    expect(html).toContain('nav-drop');
    expect(html).toContain('header-actions');
    expect(html).toContain('mobile-nav-toggle');
    expect(html).toContain('lang-switch');
    expect(html).toContain('site-footer');
    expect(html).toContain('footer-grid');
    expect(html).toContain('mobile-cta');
    expect(html).toContain('European new energy distribution and service platform.');
  });

  it('renders media_hero, image_cards, chips, media_text and cta_band safely', async () => {
    const base = makeFetch();
    const content: ContentResponse = {
      path: '/',
      title: 'Home',
      body: {
        blocks: [
          {
            type: 'media_hero',
            props: {
              eyebrow: 'B2B', kicker: 'E2C B.V.', title: 'European new energy distribution',
              subtitle: 'Lead text', image: 'https://cdn.example.com/hero.jpg',
              video: 'https://cdn.example.com/hero.mp4', variant: 'immersive', compact: false, fadeBottom: true,
              stats: ['Model A', 'Model B'],
              actions: [
                { label: 'Choose model', href: '/cooperation', variant: 'primary' },
                { label: 'Brand partnership', href: '/partner-program/brand-apply', variant: 'secondary' }
              ]
            }
          },
          {
            type: 'image_cards',
            props: {
              title: 'Models', columns: 4, variant: 'coop', sectionStyle: 'glass',
              items: [{ image: 'https://cdn.example.com/a.jpg', eyebrow: 'Core', title: 'Installers', text: 'Project cooperation', links: [{ label: 'View', href: '/cooperation/installers', variant: 'outline' }] }]
            }
          },
          { type: 'chips', props: { title: 'Capabilities', variant: 'capability', surface: 'muted', items: [{ label: 'Brand management' }] } },
          { type: 'media_text', props: { title: 'About', paragraphs: ['P1', 'P2'], bullets: ['B1'], image: 'https://cdn.example.com/b.jpg', imageAlt: 'B', mediaPosition: 'right', sectionStyle: 'muted' } },
          { type: 'cta_band', props: { title: 'Ready?', text: 'Talk to us', image: 'https://cdn.example.com/c.jpg', variant: 'immersive-bottom', actions: [{ label: 'Apply', href: '/cooperation', variant: 'primary' }] } },
          { type: 'unknown_widget', props: { title: 'x', href: 'javascript:alert(1)' } }
        ]
      }
    };
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/content') && url.searchParams.get('path') === '/') {
        return new Response(JSON.stringify({ code: 0, msg: 'ok', data: content }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('hero-immersive');
    expect(html).toContain('hero-bg');
    expect(html).toContain('hero-overlay');
    expect(html).toContain('hero-3d');
    expect(html).toContain('hero-kicker');
    expect(html).toContain('hero-stats');
    expect(html).toContain('hero.mp4');
    expect(html).toContain('class="grid grid-4"');
    expect(html).toContain('coop-card glass-card');
    expect(html).toContain('glass-section');
    expect(html).toContain('site-section--tight');
    expect(html).toContain('capability-strip');
    expect(html).toContain('class="split reverse"');
    expect(html).toContain('split-media');
    expect(html).toContain('immersive-bottom');
    expect(html).toContain('bottom-bg');
    expect(html).toContain('glass-card');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).toContain('hf-block-unknown');
    expect(html).toContain('Model A');
    expect(html).toContain('Brand management');
  });

  it('adds controlled client script, ignores custom_js and redirects account 401 to login', async () => {
    const base = makeFetch();
    const site = { ...baseSite, ...({ custom_js: 'window.__evil=1' } as Record<string, unknown>) } as SitePayload;
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/site')) {
        return new Response(JSON.stringify({ code: 0, msg: 'ok', data: { specVersion: '1.0', site } }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname.endsWith('/content') && url.searchParams.get('path') === '/account') {
        return new Response(JSON.stringify({ code: 401, msg: 'unauthorized', data: null }), { status: 401, headers: { 'content-type': 'application/json' } });
      }
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('/hf-client.js');
    expect(html).not.toContain('window.__evil');
    expect(html).not.toContain('custom_js');

    const script = await app.request('/hf-client.js', {}, env);
    expect(script.status).toBe(200);
    expect(script.headers.get('content-type')).toContain('javascript');
    const js = await script.text();
    expect(js).toContain('mobile-nav-toggle');
    expect(js).toContain('hero-video');
    expect(js).toContain('is-ready');
    expect(js).toContain('data-consent-setting');
    expect(js).not.toContain('eval(');

    const loginRes = await app.request('/account', { headers: { accept: 'text/html' } }, env);
    expect(loginRes.status).toBe(303);
    expect(loginRes.headers.get('location')).toBe('/login?returnTo=%2Faccount');
  });

  it('applies configurable blockSchema variant and layout class mappings from CMS', async () => {
    const base = makeFetch();
    const site: SitePayload = {
      ...baseSite,
      blockSchema: {
        media_hero: { variants: { immersive: { class: 'custom-hero', layout: 'immersive' } } },
        image_cards: {
          sectionStyles: { glass: 'custom-glass-section' },
          layoutClasses: { '4': 'custom-grid-4' },
          variants: { coop: { class: 'custom-coop-card', layout: 'coop' } }
        },
        chips: { variants: { capability: { class: 'custom-chips', layout: 'capability' } } },
        media_text: { layoutClasses: { right: 'custom-split-reverse' } },
        cta_band: { variants: { 'immersive-bottom': { class: 'custom-cta-band', layout: 'immersive-bottom' } } }
      }
    };
    const content: ContentResponse = {
      path: '/',
      title: 'Configured',
      body: {
        blocks: [
          { type: 'media_hero', props: { title: 'Hero', variant: 'immersive', image: 'https://cdn.example.com/h.jpg' } },
          { type: 'image_cards', props: { title: 'Cards', variant: 'coop', sectionStyle: 'glass', columns: 4, items: [{ title: 'Card', text: 'Body' }] } },
          { type: 'chips', props: { title: 'Chips', variant: 'capability', items: [{ label: 'One' }] } },
          { type: 'media_text', props: { title: 'Text', paragraphs: ['P'], mediaPosition: 'right' } },
          { type: 'cta_band', props: { title: 'CTA', text: 'Go', variant: 'immersive-bottom' } }
        ]
      }
    };
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/site')) return new Response(JSON.stringify({ code: 0, msg: 'ok', data: { specVersion: '1.0', site } }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.pathname.endsWith('/content')) return new Response(JSON.stringify({ code: 0, msg: 'ok', data: content }), { status: 200, headers: { 'content-type': 'application/json' } });
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('class="custom-hero"');
    expect(html).toContain('custom-coop-card');
    expect(html).toContain('custom-glass-section');
    expect(html).toContain('custom-grid-4');
    expect(html).toContain('custom-chips');
    expect(html).toContain('custom-split-reverse');
    expect(html).toContain('class="custom-cta-band"');
    expect(html).not.toContain('class="hero-immersive');
  });

  it('injects client translation config/scripts for non-default locales when enabled', async () => {
    const base = makeFetch();
    const site: SitePayload = {
      ...baseSite,
      translation: { enabled: true, token: 'tok_secret_1', senseId: 'sense_demo', fingerprint: 'common' }
    };
    const content: ContentResponse = { ...homeContent, path: '/', title: 'Home' };
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/site')) return new Response(JSON.stringify({ code: 0, msg: 'ok', data: { specVersion: '1.0', site } }), { status: 200, headers: { 'content-type': 'application/json' } });
      if (url.pathname.endsWith('/content')) return new Response(JSON.stringify({ code: 0, msg: 'ok', data: content }), { status: 200, headers: { 'content-type': 'application/json' } });
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const enHtml = await (await app.request('/', {}, env)).text();
    expect(enHtml).not.toContain('window.__E2C_I18N__');
    const zhHtml = await (await app.request('/zh', {}, env)).text();
    expect(zhHtml).toContain('window.__E2C_I18N__');
    expect(zhHtml).toContain('"token":"tok_secret_1"');
    expect(zhHtml).toContain('"senseId":"sense_demo"');
    expect(zhHtml).toContain('"lang":"zh"');
    expect(zhHtml).toContain(`/laker-translation.iife.js?v=${CURRENT_VERSION}`);
    expect(zhHtml).toContain(`/hf-translation.js?v=${CURRENT_VERSION}`);
    expect(zhHtml).toContain('rel="preconnect" href="https://api.hottol.com"');
    expect(zhHtml).toContain('data-site="demo"');
    expect(zhHtml).toContain('body data-site="demo" class="hf-translating"');
    expect(zhHtml).toContain('rel="preload" as="script"');
    expect(enHtml).not.toContain('https://api.hottol.com');
    expect(enHtml).not.toContain('body class="hf-translating"');

    const sdk = await app.request('/laker-translation.iife.js', {}, env);
    expect(sdk.status).toBe(200);
    expect(sdk.headers.get('content-type')).toContain('javascript');
    expect(sdk.headers.get('cache-control')).toContain('immutable');
    expect(await sdk.text()).toContain('LakerTranslation');
    const client = await app.request('/hf-translation.js', {}, env);
    expect(client.status).toBe(200);
    const clientJs = await client.text();
    expect(clientJs).toContain('window.__E2C_I18N__');
    expect(clientJs).toContain('translateBatchUncached');
    expect(clientJs).toContain('requestIdleCallback');
    expect(clientJs).toContain('isNearViewport');
  });

  it('renders prose, content forms, data tables, cookie settings and content sections', async () => {
    const base = makeFetch();
    const content: ContentResponse = {
      path: '/privacy-policy',
      title: 'Privacy Policy',
      body: {
        blocks: [
          { type: 'prose', props: { title: 'Privacy Policy', breadcrumbLabel: 'Privacy Policy', lastUpdated: '1 January 2027', version: '2027-01', sections: [{ heading: '1. Controller', paragraphs: 'E2C B.V. is the controller.', bullets: 'Data\nLogs', ordered: false, tableHeaders: 'Purpose,Legal basis', tableRows: 'Handling|Contract', tableFirstColumnBold: false }] } },
          { type: 'content_form', props: { formKey: 'contact', eyebrow: 'Contact', title: 'Send us a message', description: 'Tell us what you need.', inquiryType: 'contact', submitLabel: 'Send message', fields: [{ name: 'name', label: 'Name', type: 'text', required: true, placeholder: '' }, { name: 'email', label: 'Email', type: 'email', required: true, placeholder: '' }, { name: 'message', label: 'Message', type: 'textarea', required: true }, { name: 'privacy', label: 'I agree to the Privacy Policy', type: 'checkbox', required: true }], hiddenFields: { customer_type: 'contact' }, asideEyebrow: 'Contact details', asideTitle: 'E2C B.V.', asideText: 'The Netherlands', asideStepsTitle: 'What happens next', asideSteps: [{ title: 'Routing', text: 'Routed to the right team' }], asideFootnote: 'For privacy requests contact privacy@e2c-energy.com.' } },
          { type: 'data_table', props: { title: 'Resources', heading: 'Access model', headers: ['Availability', 'Who can access'], rows: [['Public', 'All visitors'], ['Partner access', 'Approved partners']], firstColumnBold: false, surface: 'standard' } },
          { type: 'cookie_settings', props: { title: 'Cookie Settings', breadcrumbLabel: 'Cookie Settings', intro: 'Manage cookies [Cookie Policy](/cookie-policy).', items: [{ key: 'necessary', title: 'Strictly necessary', text: 'Security', alwaysOn: true }, { key: 'analytics', title: 'Analytics', text: 'GA4', alwaysOn: false }], version: 'Consent version: 2027-01.' } },
          { type: 'content_section', props: { title: 'Compare cooperation models', subtitle: 'Decision essentials', layout: 'muted', tables: [{ heading: 'Market', headers: 'Dimension,Installers', rows: 'Positioning|Core customers' }], actions: [{ label: 'Contact', href: '/contact', variant: 'outline' }] } }
        ]
      }
    };
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname.endsWith('/content')) return new Response(JSON.stringify({ code: 0, msg: 'ok', data: content }), { status: 200, headers: { 'content-type': 'application/json' } });
      return base.fetchImpl(input, init);
    };
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/privacy-policy', {}, env)).text();
    expect(html).toContain('policy-content');
    expect(html).toContain('1. Controller');
    expect(html).toContain('Last updated:');
    expect(html).toContain('E2C B.V. is the controller.');
    expect(html).toContain('form-with-aside');
    expect(html).toContain('Send us a message');
    expect(html).toContain('action="/api/hff/forms/contact"');
    expect(html).toContain('name="customer_type"');
    expect(html).toContain('Contact details');
    expect(html).toContain('class="compare"');
    expect(html).toContain('Approved partners');
    expect(html).toContain('cookie-settings');
    expect(html).toContain('data-consent-setting="analytics"');
    expect(html).toContain('Compare cooperation models');
    expect(html).toContain('Core customers');
    expect(html).not.toContain('Unsupported block:');
  });

  it('serves the optimized E2C logo/favicon and injects loading feedback and speculation rules', async () => {
    const app = createApp({ fetchImpl: makeFetch().fetchImpl });
    for (const path of ['/e2c-logo.svg', '/favicon.svg', '/favicon.ico']) {
      const res = await app.request(path, {}, env);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('image/svg+xml');
      expect(res.headers.get('cache-control')).toContain('immutable');
      const body = await res.text();
      expect(body).toContain('<svg');
      expect(body).toContain('E2C Energy');
    }
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('rel="icon"');
    expect(html).toContain('/favicon.svg?v=');
    expect(html).toContain('class="site-brand-mark"');
    expect(html).toContain('aria-label="E2C Energy"');
    expect(html).toContain('site-brand-mark--footer');
    expect(html).toContain('class="hf-route-progress"');
    expect(html).toContain('type="speculationrules"');
    expect(html).toContain('"eagerness":"moderate"');
  });

  it('does not duplicate the site name when the page title already includes it', () => {
    const site: SitePayload = {
      ...baseSite,
      name: 'Demo Store',
      seo: { titleTemplate: '{title} · Demo Store', defaultTitle: 'Demo Store' }
    };
    expect(resolvePageTitle(site, { path: '/about', title: 'About — Demo Store', body: { blocks: [] } })).toBe('About — Demo Store');
    expect(resolvePageTitle(site, { path: '/about', title: 'About', body: { blocks: [] } })).toBe('About · Demo Store');
  });

  it('emits valid theme CSS with balanced strings and real check-mark content', () => {
    const css = buildThemeCss(undefined, '');
    expect(css).toContain('content:"✓"');
    expect(css).not.toContain('鉁');
    const quotes = css.match(/"/g) || [];
    expect(quotes.length % 2).toBe(0);
    const oddLines = css.split('\n').filter((line) => (line.match(/"/g) || []).length % 2 === 1);
    expect(oddLines).toEqual([]);
  });

  it('keeps version files consistent with the 1.00.000 scheme', () => {
    const version = readFileSync(resolve(ROOT, 'VERSION'), 'utf8').trim();
    expect(version).toMatch(/^\d+\.\d{2}\.\d{3}$/);
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe(version);
    const ts = readFileSync(resolve(ROOT, 'src/version.ts'), 'utf8');
    expect(ts).toContain(`FRAMEWORK_VERSION = '${version}'`);
  });

  it('renders catalog blocks from CMS-configured props without hardcoded content', async () => {
    const products: ContentResponse = {
      path: '/products',
      title: 'Products',
      body: {
        blocks: [
          {
            type: 'product_categories',
            props: {
              title: 'Categories',
              columns: 3,
              items: [{ title: 'Inverters', text: '12 products', href: '/products?category=inverters', cta: 'View products' }]
            }
          },
          {
            type: 'product_grid',
            props: {
              title: 'Available products',
              columns: 4,
              viewAllLabel: 'All products',
              viewAllHref: '/products?all=1',
              items: [
                { title: 'SUN-5K', text: 'Deye · SKU DSK', image: 'https://cdn.example.com/sun.jpg', href: '/products/sun-5k', cta: 'View product' }
              ]
            }
          },
          {
            type: 'brand_wall',
            props: {
              title: 'Brands',
              items: [{ title: 'Deye', role: 'Tier-1', image: 'https://cdn.example.com/deye.png', href: '/products?brand=deye' }]
            }
          },
          {
            type: 'product_detail',
            props: {
              eyebrow: 'Product',
              title: 'SUN-5K',
              model: 'DSK-5K',
              images: ['https://cdn.example.com/sun.jpg'],
              params: [{ label: 'Brand', value: 'Deye' }],
              description: 'Hybrid inverter\nFor residential use.',
              showDescription: true,
              backLabel: 'Back to catalogue',
              backHref: '/products',
              inquireLabel: 'Request a quote',
              datasheetUrl: 'https://cdn.example.com/sun.pdf'
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/products': products } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/products', {}, env)).text();
    expect(html).toContain('data-hf-block="product-categories"');
    expect(html).toContain('Inverters');
    expect(html).toContain('12 products');
    expect(html).toContain('SUN-5K');
    expect(html).toContain('All products');
    expect(html).toContain('https://cdn.example.com/deye.png');
    expect(html).toContain('hf-product-detail');
    expect(html).toContain('Hybrid inverter');
    expect(html).toContain('Request a quote');
    expect(html).toContain('Back to catalogue');
  });

  it('renders immersive hero video + 3D layer + scroll cue and reveal attributes', async () => {
    const content: ContentResponse = {
      path: '/',
      title: 'Home',
      body: {
        blocks: [
          {
            type: 'media_hero',
            props: {
              variant: 'immersive',
              fullHeight: true,
              animation: 'full',
              scrollLabel: 'Scroll to explore',
              title: 'Immersive hero',
              subtitle: 'Video background',
              image: 'https://cdn.example.com/poster.jpg',
              video: 'https://cdn.example.com/hero.mp4',
              stats: ['2000 m² warehouse'],
              actions: [{ label: 'Become a Partner', href: '/contact', variant: 'primary' }]
            }
          },
          {
            type: 'cta_band',
            props: {
              variant: 'immersive-bottom',
              eyebrow: 'Next step',
              title: 'Professional CTA',
              text: 'Talk to our team.',
              badges: ['24h response', 'Local stock'],
              actions: [{ label: 'Contact us', href: '/contact', variant: 'primary' }]
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/', {}, env)).text();
    expect(html).toContain('data-hf-anim="full"');
    expect(html).toContain('hero-3d-cube');
    expect(html).toContain('data-hero-scroll');
    expect(html).toContain('Scroll to explore');
    expect(html).toContain('class="hero-video"');
    expect(html).toContain('poster="https://cdn.example.com/poster.jpg"');
    expect(html).toContain('data-hf-reveal');
    expect(html).toContain('hf-cta-panel');
    expect(html).toContain('Next step');
    expect(html).toContain('24h response');
  });

  it('renders short-video story cards with CMS-driven lightbox data', async () => {
    const content: ContentResponse = {
      path: '/stories',
      title: 'Stories',
      body: {
        blocks: [
          {
            type: 'video_stories',
            props: {
              eyebrow: 'Inside E2C',
              title: 'Stories',
              columns: 3,
              items: [
                {
                  title: 'Rotterdam warehouse',
                  caption: 'Local stock ready for channel partners.',
                  poster: 'https://cdn.example.com/warehouse.jpg',
                  video: 'https://cdn.example.com/story.mp4',
                  duration: '0:45',
                  href: '/about',
                  cta: 'About E2C'
                },
                {
                  title: 'Installer support',
                  caption: 'Technical guidance on site.',
                  poster: 'https://cdn.example.com/installer.jpg'
                }
              ]
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/stories': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/stories', {}, env)).text();
    expect(html).toContain('data-hf-block="video-stories"');
    expect(html).toContain('data-hf-story');
    expect(html).toContain('data-video="https://cdn.example.com/story.mp4"');
    expect(html).toContain('data-poster="https://cdn.example.com/warehouse.jpg"');
    expect(html).toContain('hf-story-duration');
    expect(html).toContain('0:45');
    expect(html).toContain('Installer support');
    expect(html).toContain('data-cta="About E2C"');
  });

  it('renders CTA trust stats in content form aside', async () => {
    const content: ContentResponse = {
      path: '/contact',
      title: 'Contact',
      body: {
        blocks: [
          {
            type: 'content_form',
            props: {
              formKey: 'contact',
              title: 'Request a quote',
              fields: [{ name: 'email', label: 'Email', type: 'email', required: true }],
              asideTitle: 'Why partner with E2C',
              asideStats: [
                { value: '2000 m²', label: 'Rotterdam warehouse' },
                { value: '24h', label: 'Response time' }
              ],
              asideBullets: 'Local stock\nTechnical support'
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/contact': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/contact', {}, env)).text();
    expect(html).toContain('hf-cta-stats');
    expect(html).toContain('2000 m²');
    expect(html).toContain('Rotterdam warehouse');
    expect(html).toContain('24h');
  });

  it('renders rich brand detail pages with brand products', async () => {
    const content: ContentResponse = {
      path: '/brands/deye',
      title: 'Deye',
      body: {
        blocks: [
          {
            type: 'brand_detail',
            props: {
              eyebrow: 'Brand partner',
              title: 'Deye',
              role: 'Official Authorized Tier-1 Distributor',
              lead: 'Deye inverters and storage through E2C.',
              logo: 'https://cdn.example.com/deye.png',
              image: 'https://cdn.example.com/deye-bg.jpg',
              website: 'https://www.deyeinverter.com',
              websiteLabel: 'Visit brand website',
              contactLabel: 'Contact sales',
              contactHref: '/contact',
              facts: [
                { value: '25', label: 'Products' },
                { value: '4', label: 'Categories' },
                { value: 'Rotterdam', label: 'Local warehouse' }
              ],
              categories: ['Inverter', 'Battery'],
              storyTitle: 'About Deye',
              story: 'First paragraph.\nSecond paragraph.',
              highlightsTitle: 'Why buy through E2C',
              highlights: ['Authorised channel partner', 'Local stock'],
              productsTitle: 'Products from Deye',
              productsSubtitle: 'Available with local stock.',
              productsColumns: 4,
              brand: { id: 4, name: 'Deye', slug: 'deye', logo: 'https://cdn.example.com/deye.png' },
              products: [
                { title: 'SUN-5K', text: 'Deye · SKU DSK', image: 'https://cdn.example.com/sun.jpg', href: '/products/sun-5k', cta: 'View product' }
              ]
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/brands/deye': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/brands/deye', {}, env)).text();
    expect(html).toContain('data-hf-block="brand-detail"');
    expect(html).toContain('data-hf-brand="deye"');
    expect(html).not.toContain('class="page-title"');
    expect(html).toContain('hf-brand-hero-logo');
    expect(html).toContain('Official Authorized Tier-1 Distributor');
    expect(html).toContain('Visit brand website');
    expect(html).toContain('Contact sales');
    expect(html).toContain('hf-brand-fact');
    expect(html).toContain('25');
    expect(html).toContain('hf-brand-cat');
    expect(html).toContain('Inverter');
    expect(html).toContain('About Deye');
    expect(html).toContain('Why buy through E2C');
    expect(html).toContain('hf-brand-products');
    expect(html).toContain('Products from Deye');
    expect(html).toContain('SUN-5K');
  });

  it('renders polished product detail with breadcrumbs, brand row, specs and trust list', async () => {
    const content: ContentResponse = {
      path: '/products/sun-5k',
      title: 'SUN-5K',
      body: {
        blocks: [
          {
            type: 'product_detail',
            props: {
              eyebrow: 'Product',
              title: 'SUN-5K Hybrid Inverter',
              model: 'DSK-5K',
              images: ['https://cdn.example.com/sun-1.jpg', 'https://cdn.example.com/sun-2.jpg'],
              params: [
                { label: 'Model', value: 'DSK-5K' },
                { label: 'Brand', value: 'Deye' }
              ],
              description: 'Hybrid inverter for residential use.',
              highlights: ['5 kW output', 'Hybrid ready'],
              brandName: 'Deye',
              brandSlug: 'deye',
              brandLogo: 'https://cdn.example.com/deye.png',
              categoryName: 'Inverter',
              categorySlug: 'inverter',
              stockStatus: 'in_stock',
              stockInLabel: 'In stock',
              stockOutLabel: 'Check availability',
              trustItems: ['Local stock in Rotterdam', 'Technical support'],
              homeLabel: 'Home',
              homeHref: '/',
              productsLabel: 'Products',
              backLabel: 'Back to products',
              backHref: '/products',
              inquireLabel: 'Inquire Now',
              stockLabel: 'Check Stock',
              showDescription: true
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/products/sun-5k': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/products/sun-5k', {}, env)).text();
    expect(html).toContain('hf-product-crumbs');
    expect(html).toContain('href="/brands/deye"');
    expect(html).toContain('hf-product-brand');
    expect(html).toContain('products?category=inverter');
    expect(html).toContain('hf-product-stock--in');
    expect(html).toContain('In stock');
    expect(html).toContain('hf-product-stage');
    expect(html).toContain('hf-product-thumb');
    expect(html).toContain('hf-spec-grid');
    expect(html).toContain('hf-spec-item');
    expect(html).toContain('hf-product-trust');
    expect(html).toContain('Local stock in Rotterdam');
    expect(html).toContain('hf-product-highlights');
    expect(html).toContain('Back to products');
  });

  it('renders Tesla-style product detail sections: sticky nav, highlights and specs', async () => {
    const content: ContentResponse = {
      path: '/products/sun-5k',
      title: 'SUN-5K',
      body: {
        blocks: [
          {
            type: 'product_detail',
            props: {
              eyebrow: 'Product',
              title: 'SUN-5K Hybrid Inverter',
              model: 'DSK-5K',
              brandName: 'Deye',
              brandSlug: 'deye',
              categoryName: 'Inverter',
              categorySlug: 'inverter',
              stockStatus: 'in_stock',
              tags: ['Hybrid', '5 kW'],
              images: ['https://cdn.example.com/sun-1.jpg'],
              params: [
                { label: 'Model', value: 'DSK-5K' },
                { label: 'Power', value: '5 kW' }
              ],
              description: 'Hybrid inverter for residential use.',
              highlights: ['5 kW output', 'Hybrid ready'],
              overviewLabel: 'Overview',
              featuresLabel: 'Highlights',
              specsLabel: 'Specifications',
              inquireLabel: 'Inquire Now',
              trustItems: ['Local stock in Rotterdam'],
              showDescription: true
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/products/sun-5k': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/products/sun-5k', {}, env)).text();
    expect(html).toContain('class="hf-pdp-nav"');
    expect(html).toContain('href="#pdp-overview"');
    expect(html).toContain('href="#pdp-features"');
    expect(html).toContain('href="#pdp-specs"');
    expect(html).toContain('id="pdp-features"');
    expect(html).toContain('id="pdp-specs"');
    expect(html).toContain('hf-pdp-tags');
    expect(html).toContain('Hybrid');
    expect(html).toContain('hf-pdp-step');
    expect(html).toContain('hf-spec-grid--full');
    expect(html).toContain('Specifications');
  });

  it('renders brand page sticky subnav and scenario scenes', async () => {
    const content: ContentResponse = {
      path: '/brands/deye',
      title: 'Deye',
      body: {
        blocks: [
          {
            type: 'brand_detail',
            props: {
              brand: { id: 4, name: 'Deye', slug: 'deye' },
              title: 'Deye',
              role: 'Official Authorized Tier-1 Distributor',
              lead: 'Deye products through E2C.',
              facts: [{ value: '25', label: 'Products' }],
              storyTitle: 'About Deye',
              story: 'Brand story.',
              highlights: ['Authorised partner'],
              productsTitle: 'Products from Deye',
              products: [{ title: 'SUN-5K', href: '/products/sun-5k', image: 'https://cdn.example.com/sun.jpg' }],
              scenesEyebrow: 'Scenarios',
              scenesTitle: 'Deye in real projects',
              scenesSubtitle: 'Where Deye products are deployed.',
              scenes: [
                {
                  title: 'Residential storage',
                  text: 'Hybrid inverters and batteries for homes.',
                  image: 'https://cdn.example.com/home.jpg',
                  href: '/solutions/residential',
                  cta: 'Explore'
                }
              ],
              navOverviewLabel: 'Overview',
              navScenesLabel: 'Scenarios',
              navProductsLabel: 'Products',
              contactLabel: 'Contact sales',
              contactHref: '/contact'
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/brands/deye': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/brands/deye', {}, env)).text();
    expect(html).toContain('class="hf-brand-subnav"');
    expect(html).toContain('href="#brand-overview"');
    expect(html).toContain('href="#brand-scenes"');
    expect(html).toContain('href="#brand-products"');
    expect(html).toContain('id="brand-scenes"');
    expect(html).toContain('hf-brand-scene');
    expect(html).toContain('Deye in real projects');
    expect(html).toContain('Residential storage');
    expect(html).toContain('href="/solutions/residential"');
  });

  it('renders product pagination with prev/next, numbered pages and info', async () => {
    const content: ContentResponse = {
      path: '/products',
      title: 'Products',
      body: {
        blocks: [
          {
            type: 'product_grid',
            props: {
              title: 'Available products',
              columns: 2,
              pagerPrevLabel: 'Previous',
              pagerNextLabel: 'Next',
              pagerPageLabel: 'Page {page} of {totalPages}',
              items: [
                { title: 'Product A', text: 'Deye · SKU A', image: 'https://cdn.example.com/a.jpg', href: '/products/a', cta: 'View product' },
                { title: 'Product B', text: 'Deye · SKU B', image: 'https://cdn.example.com/b.jpg', href: '/products/b', cta: 'View product' }
              ],
              pagination: {
                enabled: true,
                page: 2,
                pageSize: 2,
                total: 5,
                totalPages: 3,
                prevHref: '/products?category=inverter',
                nextHref: '/products?category=inverter&page=3',
                pages: [
                  { page: 1, href: '/products?category=inverter', current: false },
                  { page: 2, href: '/products?category=inverter&page=2', current: true },
                  { page: 3, href: '/products?category=inverter&page=3', current: false }
                ]
              }
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/products': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/products?category=inverter&page=2', {}, env)).text();
    expect(html).toContain('class="hf-pagination"');
    expect(html).toContain('rel="prev"');
    expect(html).toContain('rel="next"');
    expect(html).toContain('href="/products?category=inverter"');
    expect(html).toContain('href="/products?category=inverter&amp;page=3"');
    expect(html).toContain('aria-current="page">2<');
    expect(html).toContain('Page 2 of 3');
    expect(html).toContain('hf-pager-btn');
  });

  it('injects scoped custom code: site JS, longest-prefix CSS/JS and page CSS/JS', async () => {
    const brandContent: ContentResponse = {
      path: '/brands/deye',
      title: 'Deye',
      customCss: '.page-only{outline:0}',
      customJs: 'window.pageCode=1;</script>',
      body: { blocks: [{ type: 'brand_detail', props: { title: 'Deye', brand: { name: 'Deye', slug: 'deye' } } }] }
    };
    const aboutContent: ContentResponse = {
      path: '/about',
      title: 'About',
      body: { blocks: [{ type: 'media_hero', props: { title: 'About' } }] }
    };
    const { fetchImpl } = makeFetch({
      contentByPath: { '/brands/deye': brandContent, '/about': aboutContent },
      sitePatch: {
        customJs: 'window.siteCode=1;',
        customCode: [
          { prefix: '/brands', css: '.prefix-brand{color:red}', js: 'window.brandPrefix=1;' },
          { prefix: '/brands/deye', css: '.prefix-deye{color:blue}', js: 'window.deyePrefix=1;' }
        ]
      }
    });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/brands/deye', {}, env)).text();
    expect(html).toContain('data-hf-custom-js="site"');
    expect(html).toContain('window.siteCode=1;');
    expect(html).toContain('data-hf-custom-css="prefix:/brands/deye"');
    expect(html).toContain('.prefix-deye{color:blue}');
    expect(html).not.toContain('.prefix-brand{color:red}');
    expect(html).toContain('data-hf-custom-js="prefix:/brands/deye"');
    expect(html).toContain('data-hf-custom-css="page"');
    expect(html).toContain('.page-only{outline:0}');
    expect(html).toContain('data-hf-custom-js="page"');
    expect(html).toContain('window.pageCode=1;<\\/script>');
    expect(html).not.toContain('window.pageCode=1;</script>');
    expect(html.indexOf('window.siteCode=1;')).toBeLessThan(html.indexOf('window.pageCode=1;'));

    clearHeadlessCache();
    const app2 = createApp({ fetchImpl });
    const about = await (await app2.request('/about', {}, env)).text();
    expect(about).toContain('data-hf-custom-js="site"');
    expect(about).toContain('window.siteCode=1;');
    expect(about).not.toContain('prefix:/brands');
    expect(about).not.toContain('.page-only');
  });

  it('renders CMS post list, collection list and collection items cards', async () => {
    const content: ContentResponse = {
      path: '/case-studies',
      title: 'Case Studies',
      body: {
        blocks: [
          {
            type: 'post_list',
            props: {
              title: 'Projects in practice',
              columns: 3,
              emptyText: 'Coming soon',
              items: [
                { title: 'Project A', text: 'Excerpt text', image: 'https://cdn.example.com/a.jpg', href: '/case-studies/project-a', cta: 'Read case study', date: '2026-12-01' }
              ]
            }
          },
          {
            type: 'collection_list',
            props: {
              title: 'Collections',
              columns: 3,
              items: [{ title: 'Top sellers', text: 'Desc', href: '/collections/top-sellers', cta: 'View collection' }]
            }
          },
          {
            type: 'collection_items',
            props: {
              title: 'Top sellers',
              columns: 3,
              items: [{ title: 'Inverter X', text: 'Product · SKU1', href: '/products/x', cta: 'View product' }]
            }
          }
        ]
      }
    };
    const { fetchImpl } = makeFetch({ contentByPath: { '/case-studies': content } });
    const app = createApp({ fetchImpl });
    const html = await (await app.request('/case-studies', {}, env)).text();
    expect(html).toContain('data-hf-block="post-list"');
    expect(html).toContain('data-hf-block="collection-list"');
    expect(html).toContain('data-hf-block="collection-items"');
    expect(html).toContain('class="hf-content-grid"');
    expect(html).toContain('Project A');
    expect(html).toContain('Read case study');
    expect(html).toContain('2026-12-01');
    expect(html).toContain('href="/collections/top-sellers"');
    expect(html).toContain('View collection');
    expect(html).toContain('Inverter X');
    expect(html).toContain('View product');
  });

  it('redirects /login to the external partners portal and exposes data-login-path', async () => {
    const { fetchImpl } = makeFetch({
      sitePatch: {
        capabilities: {
          forms: { enabled: true },
          auth: { enabled: true, loginPath: 'https://partners.e2c-energy.com/', logoutPath: '/logout', accountPath: '/account' }
        }
      }
    });
    const app = createApp({ fetchImpl });
    const login = await app.request('/login', {}, env);
    expect(login.status).toBe(303);
    expect(login.headers.get('location')).toBe('https://partners.e2c-energy.com/');
    const home = await (await app.request('/', {}, env)).text();
    expect(home).toContain('data-login-path="https://partners.e2c-energy.com/"');
    const clientJs = await (await app.request('/hf-client.js', {}, env)).text();
    expect(clientJs).toContain('getAttribute("data-login-path")');
  });

  it('renders global lead modal, cookie banner and WhatsApp float from CMS payload only', async () => {
    const { fetchImpl } = makeFetch();
    const app = createApp({ fetchImpl });
    const plain = await (await app.request('/', {}, env)).text();
    expect(plain).not.toContain('id="hf-lead-modal"');
    expect(plain).not.toContain('id="hf-cookie-banner"');
    expect(plain).not.toContain('id="hf-whatsapp"');

    const patched = makeFetch({
      sitePatch: {
        leadModal: {
          eyebrow: 'Contact sales',
          title: 'Custom lead title',
          submitLabel: 'Send request',
          successMessage: 'Custom success',
          privacyText: 'We respect privacy.',
          privacyHref: '/privacy-policy',
          fields: [{ name: 'email', label: 'Work email', type: 'email', required: true, placeholder: 'you@example.com' }]
        },
        cookieBanner: {
          text: 'Custom cookie text',
          policyLabel: 'Cookie policy',
          policyHref: '/cookie-policy',
          privacyLabel: 'Privacy',
          privacyHref: '/privacy-policy',
          rejectLabel: 'Decline',
          acceptLabel: 'Agree',
          settingsLabel: 'Manage',
          settingsHref: '/cookie-settings'
        },
        whatsappFloat: {
          enabled: true,
          label: 'Chat',
          items: [{ label: 'EU Sales', href: 'https://wa.me/31000000000' }]
        }
      }
    });
    const app2 = createApp({ fetchImpl: patched.fetchImpl });
    clearHeadlessCache();
    const html = await (await app2.request('/', {}, env)).text();
    expect(html).toContain('Custom lead title');
    expect(html).toContain('Send request');
    expect(html).toContain('Work email');
    expect(html).toContain('Custom success');
    expect(html).toContain('Custom cookie text');
    expect(html).toContain('Agree');
    expect(html).toContain('Decline');
    expect(html).toContain('https://wa.me/31000000000');
    expect(html).not.toContain('Ready to work with us?');
  });
});
