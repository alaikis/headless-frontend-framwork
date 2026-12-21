# Headless Frontend Framework — Loading Standard v1

> 版本：1.0（framework 版本采用 `1.00.000` 体系）
> 目标：让任何符合本规范的 headless 后端都可以驱动一个完整、可缓存、符合 SEO / GEO / ASO 标准的 SSR WebApp。
> 框架本身只负责加载、路由解析、SEO 注入、渲染与降级，不包含任何品牌硬编码页面。

## 1. 角色与边界

- **Headless Backend（被加载方）**：实现第 2 节的 4 个必选 API，返回站点、路由、页面内容与标准区块；可选提供搜索/表单/电商能力。
- **Framework（加载框架）**：部署为 Cloudflare Worker（Hono + TypeScript），只根据 API 返回的数据生成 HTML；内置标准区块渲染、SEO/GEO/ASO 输出、多语言路径、缓存与错误页。
- **不做的事**：不在框架中硬编码任何站点路由、品牌文案、常量数据或业务页面；不执行后端返回的任意 JS；不代理任意后台接口。

## 2. 接口约定（必选）

### 2.1 通用约定

- Base URL 由框架环境变量 `HEADLESS_API_ORIGIN` 指定，所有标准接口位于：`{HEADLESS_API_ORIGIN}/api/headless/v1/*`。
- 每个请求带查询参数 `site={HEADLESS_SITE}`，可选 `locale={locale}`（BCP47 / `en` / `zh` 等）。
- 响应统一 JSON 包：`{ "code": 0, "msg": "ok", "data": ... }`；`code` 为 `0` 或 `200` 视为成功，`404` 表示资源不存在；其他为非零错误（框架返回 502 或 404 页面）。
- 框架也兼容直接返回 `data` 载荷（无 envelope）的后端；推荐使用标准 envelope。
- 所有文本必须为 UTF-8；时间使用 ISO-8601；URL 使用绝对路径或完整 `https://`。

### 2.2 `GET /site`（必选）

参数：`site`，可选 `locale`（省略时返回默认语言站点配置）。

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "specVersion": "1.0",
    "site": {
      "key": "www",
      "name": "Demo Store",
      "defaultLocale": "en",
      "locales": [{ "code": "en", "label": "English" }, { "code": "zh", "label": "中文" }],
      "seo": {
        "titleTemplate": "{title} · Demo Store",
        "defaultTitle": "Demo Store",
        "description": "...",
        "keywords": ["..."],
        "ogImage": "https://cdn.example.com/og.jpg",
        "logo": "/logo.png",
        "sameAs": ["https://x.com/example"],
        "twitterHandle": "@example",
        "themeColor": "#00b96b",
        "robots": "index, follow",
        "organizationName": "Demo Store",
        "organizationType": "Organization"
      },
      "theme": {
        "tokens": {
          "--hf-color-bg": "#ffffff",
          "--hf-color-surface": "#ffffff",
          "--hf-color-surface-2": "#f7f8fa",
          "--hf-color-surface-3": "#f0f2f5",
          "--hf-color-text": "#000624",
          "--hf-color-text-2": "#42454c",
          "--hf-color-text-3": "#6b6f80",
          "--hf-color-border": "#e5e7eb",
          "--hf-color-brand": "#116dff",
          "--hf-color-brand-strong": "#0b4bb0",
          "--hf-color-accent": "#ff5a1f",
          "--hf-radius": "8px",
          "--hf-font": "Wix Madefor Text, Inter, sans-serif"
        },
        "css": "/* optional; sanitized, <= 120000 chars */"
      },
      "header": {
        "logo": "E2C ENERGY",
        "logoHref": "/",
        "utilityLinks": [{ "label": "Partner Login", "href": "/login" }],
        "navigation": [{ "label": "Services", "href": "/cooperation", "children": [{ "label": "Professional Installers", "href": "/cooperation/installers" }] }],
        "cta": { "label": "Apply for Cooperation", "href": "/cooperation" },
        "secondaryCta": { "label": "Brand Partnership", "href": "/partner-program/brand-apply" },
        "showLanguage": true,
        "menuStyle": "dropdown"
      },
      "navigation": [{ "label": "Home", "href": "/" }],
      "footer": {
        "brand": "E2C Energy",
        "description": "European new energy distribution and service platform.",
        "columns": [{ "heading": "Company", "links": [{ "label": "About", "href": "/about" }] }],
        "links": [{ "label": "Privacy Policy", "href": "/privacy-policy" }],
        "copyright": "© {year} Demo Store",
        "ctaPrimary": { "label": "Apply for Cooperation", "href": "/cooperation" }
      },
      "aso": { "...见 2.6..." }
    }
  }
}
```

- 框架先不带 locale 请求 `/site` 获取 `defaultLocale` 与 `locales`，然后用协商后的 locale 再请求（非默认语言时）。
- `theme.tokens` 仅允许 `--hf-*` / `--*` 形式的 CSS 变量名与安全值；框架自动生成 CSS variables 与旧站别名（`--brand`、`--brand-strong`、`--accent`、`--surface`、`--surface-2..3`、`--text`、`--text-2..3`、`--border`、`--brand-primary`、`--brand-accent`、`--surface-1`、`--text-1`、`--border-color`、`--radius`、`--font-family` 等）；`theme.css` 会被过滤危险语法并截断 120k 字符。
- `theme.css` 是 CMS 主题/全局样式配置（`theme_json.css`，e2c-cms 可叠加站点级 `site.custom_css`）；`.site-header`/`.site-nav`/`.hero-immersive`/`.immersive-bottom`/`.glass-section` 等旧站设计 CSS 存放在 CMS 主题配置中，不再由适配器代码内嵌。
- `blockSchema` 为可选 CMS 配置（`theme_json.blockSchema`），用于配置标准区块的 `variants` / `sectionStyles` / `layoutClasses` 映射：`{ "<blockType>": { "variants": { "<variant>": "class ..." | { "class": "...", "layout": "..." } }, "sectionStyles": { "<style>": "class ..." }, "layoutClasses": { "<key>": "class ..." } } }`。缺省时框架使用内置默认映射回退。
- `translation` 为可选 CMS 配置（`settings_json.translation`：`{ enabled, token, senseId, fingerprint? }`）。启用且目标语言非 en 时，框架输出 `window.__E2C_I18N__` 并加载 `/laker-translation.iife.js` 与 `/hf-translation.js`，客户端按批调用 `translateBatchUncached` 进行翻译并缓存到 localStorage；不阻塞 SSR。仅当显式设置 `TRANSLATION_SSR_ENABLED=true` 且配置 `TRANSLATION_API_TOKEN` / Workers AI 时才尝试 SSR 整页翻译（失败仍回退客户端）。
- `header` 与 `footer` 为可选标准字段，通常由 CMS 的 Header/Footer globals 生成；缺失时框架回退 `navigation`/极简 footer。`footer.copyright` 中的 `{year}` 由框架替换为当前年份。Header/Footer 全局文档本身不得出现在 `/routes`、`/content`、sitemap 或搜索索引中。
- 框架忽略后端返回的任何 `custom_js` 字段：不输出也不执行任意后端脚本；移动端菜单、语言切换、搜索、表单反馈与 capabilities 入口由框架受控脚本 `/hf-client.js` 实现。

### 2.3 `GET /routes`（必选）

参数：`site`、`locale`。返回该 locale 的规范路由列表（路径**不带 locale 前缀**，框架负责本地化）。

```json
{
  "code": 0,
  "data": {
    "routes": [
      {
        "path": "/",
        "title": "Home",
        "type": "page",
        "changefreq": "daily",
        "priority": 1.0,
        "lastmod": "2026-01-01"
      },
      {
        "path": "/about",
        "title": "About",
        "description": "About us",
        "type": "page",
        "alternates": [{ "locale": "en", "path": "/about" }, { "locale": "zh", "path": "/about" }]
      }
    ]
  }
}
```

- `noIndex: true` 的路由不进入 sitemap、llms.txt 与搜索结果索引。
- 路由清单用于 sitemap / llms / `route` 元数据；页面内容由 `/content` 按 `path` 解析。

### 2.4 `GET /content`（必选）

参数：`site`、`locale`、`path`（规范化路径，例如 `/`、`/about`；带 locale 前缀的请求会先剥离再查询）。

```json
{
  "code": 0,
  "data": {
    "path": "/about",
    "locale": "en",
    "title": "About us",
    "description": "About description",
    "excerpt": "short excerpt",
    "seo": {
      "title": "About us",
      "description": "About description",
      "canonical": "/about",
      "noIndex": false,
      "robots": "index, follow",
      "ogImage": "https://cdn.example.com/about.jpg",
      "ogType": "website",
      "keywords": ["about"],
      "jsonLd": []
    },
    "body": {
      "blocks": [
        { "type": "hero", "props": { "title": "About us", "subtitle": "...", "actions": [{ "label": "Contact", "href": "/contact" }] } }
      ]
    },
    "publishedAt": "2026-01-01T00:00:00Z",
    "updatedAt": "2026-02-01T00:00:00Z",
    "alternates": [{ "locale": "en", "path": "/about" }, { "locale": "zh", "path": "/about" }]
  }
}
```

- 路径不存在返回 `code=404`（HTTP 200/404 均可，框架映射为 404 页面）。
- `body.blocks`（或 `body.content` 数组）见第 3 节。

### 2.5 `GET /search`（可选）

参数：`site`、`locale`、`q`、`page`。返回：

```json
{ "code": 0, "data": { "items": [{ "title": "Result", "url": "/about", "excerpt": "..." }], "total": 1 } }
```

未实现时框架的 `/search` 展示空结果页面（仍可访问，noindex）。

### 2.6 ASO 字段（`site.aso`）

```json
{
  "appName": "Demo App",
  "iosAppId": "123456789",
  "androidPackage": "com.example.demo",
  "deepLinkScheme": "demoapp",
  "storeUrls": {
    "ios": "https://apps.apple.com/app/id123456789",
    "android": "https://play.google.com/store/apps/details?id=com.example.demo"
  },
  "smartBanner": { "enabled": true, "title": "Get Demo App", "rating": 4.8, "reviews": 1200, "price": "Free" },
  "manifest": { "icons": [{ "src": "/icon.png", "sizes": "192x192", "type": "image/png" }] },
  "appleAppSiteAssociation": { "applinks": { "details": [] } },
  "androidAssetLinks": []
}
```

框架据此输出：`apple-itunes-app`、`google-play-app`、`al:ios:*` / `al:android:*`、Smart App Banner、`MobileApplication` JSON-LD、`/app.webmanifest`、`/.well-known/apple-app-site-association`、`/.well-known/assetlinks.json`。

## 3. 标准区块（Blocks）规范

所有页面由 `body.blocks` 数组组成；每个区块 `{ "id"?, "type": string, "props"?: object }`。未知区块安全忽略（输出 HTML 注释，不影响其他区块）。所有文本由框架自动 HTML 转义，链接仅接受站内相对路径、`http(s):`、`mailto:`、`tel:`、`#`；`javascript:` 等协议会被丢弃。站内相对链接自动加 locale 前缀。

| type | props | 说明 |
|---|---|---|
| `hero` | `eyebrow?` `title` `subtitle?` `image?` `imageAlt?` `actions?[{label,href,style?}]` | 首屏主视觉（简单版）；建议页面第一个区块 |
| `media_hero` | `eyebrow?` `kicker?` `title` `subtitle?` `image?` `video?` `imageAlt?` `compact?` `fadeBottom?` `variant?` `stats?: string[]` `actions?[{label,href,variant?}]` | 沉浸式媒体主视觉，支持图片/静音循环视频与数据标签 |
| `rich_text` | `title?` `body: string \| string[]` | 纯文本段落（双换行分段），不接受 HTML |
| `features` | `title?` `columns? 1..4` `items:[{title,text,image?}]` | 特性网格 |
| `cards` | `title?` `columns? 1..4` `items:[{title,text?,image?,href?}]` | 卡片列表/导航 |
| `image_cards` | `eyebrow?` `title?` `subtitle?` `columns? 1..6` `variant?` `sectionStyle?` `items:[{image?,eyebrow?,title,subtitle?,text?,links?}]` `actions?` | 图片卡片网格（支持 glass/coop 等样式变体） |
| `chips` | `eyebrow?` `title?` `subtitle?` `variant?` `surface?` `items:[{label,href?}]` `gallery?` `actions?` | 标签/能力胶囊列表，可附图库与按钮 |
| `media_text` | `eyebrow?` `title?` `paragraphs?` `bullets? string[]` `note?` `footnote?` `image?` `imageAlt?` `mediaPosition? 'left'\|'right'` `sectionStyle?` `headOutside?` `actions?` | 图文并排（原 `image_text` 兼容映射） |
| `cta_band` | `title` `text?` `image?` `variant?` `actions?[{label,href,variant?}]` | 横幅式行动号召（可带背景图与 immersive 变体） |
| `cta` | `title` `text?` `actions?` | 行动号召（简单版） |
| `faq` | `title?` `items:[{question,answer}]` | 可折叠 FAQ，自动生成 `FAQPage` JSON-LD |
| `gallery` | `title?` `columns? 1..4` `items:[{image,alt?,caption?,href?}]` | 图库 |
| `image_text` | `title?` `text?` `image?` `imageAlt?` `imagePosition? 'left'\|'right'` `actions?` | 图文并排（旧别名，渲染为 `media_text`） |
| `form` | `title?` `text?` `formKey` `capability? 'forms'\|'auth'` `fields?` `submitLabel?` | 表单（见 6.1） |

未知区块安全渲染为占位提示或注释，不影响其他区块；新增 `variant`/`sectionStyle`/`surface`/`mediaPosition` 仅接受 `^[a-z0-9-]{1,24}$` 并映射为样式 class，未知值忽略。

## 4. SEO / GEO / ASO 标准输出（框架负责）

### 4.1 SEO
- SSR 完整 HTML、语义化 `header/nav/main/article/footer`、单一 `h1`（hero 或有 `hf-page-title`）。
- `<title>`、`meta description/keywords/robots`、`link rel=canonical`。
- `hreflang` 备选链接（所有 `site.locales`）+ `x-default`。
- Open Graph（`og:type/title/description/url/site_name/locale/image`）、Twitter Card。
- JSON-LD：`Organization`、`WebSite`（含 SearchAction）、`MobileApplication`、`FAQPage`、页面 `WebPage`/`Article` 及后端提供的 `jsonLd`（`content.jsonLd` / `content.seo.jsonLd`）。
- `robots.txt` 与 `/sitemap.xml`（本地化 path + 交替链接 + `lastmod/changefreq/priority`，排除 `noIndex`）。
- `noIndex` 页面或 `SEO_INDEXING=false` 时输出 `noindex, nofollow` 且 HTML `Cache-Control: no-store`。

### 4.2 GEO（Generative Engine Optimization）
- `/llms.txt`：站点摘要、关键页面列表（标题 + 链接 + 描述）。
- `/llms-full.txt`：按路由抓取内容抽取正文文本（最多 `HEADLESS_LLMS_FULL_MAX_ROUTES` 条）。
- 语义化 HTML、清晰标题层级、结构化数据（Organization/WebSite/FAQ/Article）、稳定 canonical 与多语言 hreflang、可被引用的独立页面 URL。

### 4.3 ASO（App Store Optimization）
- 见 2.6：App 元信息、Smart Banner、深度链接 meta、PWA manifest、Apple/Android 关联文件、`MobileApplication` JSON-LD。

## 5. 框架运行时约定

- **路由与本地化**：默认语言无前缀；其他语言使用 `/{locale}/...`；`?lang=` / `hff_locale` cookie / `Accept-Language` 协商；本地化内部链接与 canonical/hreflang。
- **缓存**：框架按 `HEADLESS_CACHE_TTL`（秒）内存缓存 `/site` `/routes` `/content` 响应；后端不可用时优先返回旧缓存，否则 502 错误页。
- **超时**：`HEADLESS_TIMEOUT_MS`（默认 8000）。
- **环境变量**：`HEADLESS_API_ORIGIN`（必填）、`HEADLESS_SITE`（默认 `default`）、`HEADLESS_SPEC_VERSION`（默认 `1.0`）、`PUBLIC_ORIGIN`（canonical 站点源）、`SEO_INDEXING`（`true/false`）、`HEADLESS_CACHE_TTL`、`HEADLESS_TIMEOUT_MS`、`HEADLESS_LLMS_FULL_MAX_ROUTES`。
- **健康检查**：`GET /health` 返回 `{ status, framework, version, specVersion, loadingSpec }`。
- **错误页**：404/502 为 SSR HTML（noindex，no-store），带站点 chrome；不暴露内部堆栈。
- **安全**：所有后端字段 HTML 转义；链接/图片协议白名单；JSON-LD `<` 转义；不执行后端 JS；不代理任意 API。

## 6. 一致性自检清单（后端实现方）

- [ ] `/site` 返回 `specVersion: "1.0"`、`defaultLocale`、`locales`、`seo`、`navigation`、`theme.tokens`
- [ ] `/routes` 返回规范 path（不含 locale 前缀）、`noIndex`、`changefreq/priority/lastmod`
- [ ] `/content?path=` 支持默认语言与所有 locale；缺失返回 404
- [ ] 使用标准 blocks 或明确未知区块可被安全忽略
- [ ] `seo` 字段给出 title/description/ogImage/canonical；动态内容提供 `jsonLd`（如 Article/Product）
- [ ] 提供 `aso`（如为 App 业务）与 `appleAppSiteAssociation` / `androidAssetLinks`
- [ ] 提供可选 `/search`（否则 `/search` 仅空结果）
- [ ] 所有响应 JSON 包 `{ code: 0, msg, data }`

## 6.1 可选标准 Capabilities（v1.0+）

`site.capabilities` 可声明后端支持的可选能力；框架据此启用标准交互路由，未声明时对应页面仍可作为普通内容页渲染：

```json
{
  "capabilities": {
    "forms": { "enabled": true },
    "auth": { "enabled": true, "loginPath": "/login", "logoutPath": "/logout", "accountPath": "/account" },
    "commerce": { "enabled": true, "productsPath": "/products", "cartPath": "/cart", "checkoutPath": "/cart" }
  }
}
```

### Forms
- 标准区块 `form`：`{ type: "form", props: { title?, text?, formKey, capability?: "forms"|"auth", fields:[{name,label,type,required?,placeholder?,options?,value?}], submitLabel? } }`
- 框架路由 `POST /api/hff/forms/:key` 代理到后端 `POST /api/headless/v1/forms/:key`（JSON 字段）；成功后 303 返回原页面并附 `hff_notice=success`，失败附 `hff_notice=error&hff_msg=...`。
- 后端表单提交必须做必填/类型/长度/防垃圾校验并返回 `{code:0,data:{id}}` 或 `code=400`。

### Auth
- 标准端点：`POST /api/headless/v1/auth/login` `{email,password}` → `data:{token,user}`；`GET /auth/me`（`Authorization: Bearer <token>`）→ `data:{user}`；`POST /auth/logout`。
- 框架路由：
  - `POST /api/hff/auth/login`：代理登录，将 token 写入 HttpOnly/Secure/SameSite=Lax cookie `hff_auth`，303 跳转 `returnTo`/`/account`；
  - `POST /api/hff/auth/logout` 或 `GET /logout`：清除 cookie；
  - `GET /api/hff/auth/me`：返回当前登录用户；
  - 访问需登录页面（后端 `/content` 返回 401）时自动 302 跳转 `loginPath`。
- 框架在调用后端 `/content`、`/api/hff/auth/*`、`/api/hff/commerce/*` 时携带 `Authorization: Bearer <cookie token>`。

### Commerce
- 标准端点（经后端适配）：`GET /commerce/products`、`GET/POST/PUT/DELETE /commerce/cart/:cartKey/...`、`POST /commerce/cart/:cartKey/checkout`、`GET /commerce/account/orders`、`GET /commerce/manifest`、`GET /commerce/payment-methods`。
- 框架代理 `ALL /api/hff/commerce/*` → 后端 `.../api/headless/v1/commerce/*`（仅允许 `[A-Za-z0-9/_-]` 路径、禁止 `..`，转发 cookie 对应 Bearer token，`Cache-Control: no-store`）。
- 商品列表/详情可由后端以标准 blocks + `cards` 形式输出（e2c-cms 适配器在 ERP 不可用时回退到标准目录）。

## 7. E2C CMS 适配实现（已落地）

`e2c-cms` 已在 `src/routes/headless.ts` 实现标准适配端点（挂载于 `/api/headless/v1`，无需员工登录，带 CORS/限流/缓存）：

| 标准端点 | e2c-cms 数据来源 / 行为 |
|---|---|
| `GET /api/headless/v1/site` | `site` + `languages` + `navigation` + `site_theme`/`theme_json` + `seo_json` + `settings.aso` + 已发布 `header`/`footer` globals → `SitePayload`（含 `header` 与完整 `footer`） |
| `GET /api/headless/v1/routes` | 已发布 `content(type=page/post)` 的规范路径（`www-*` slug 映射为 `/about` 等）+ 系统路由（`/products`、`/case-studies`、`/news`、`/login`、`/account`、`/search`）；排除 `header`/`footer`/占位页，去重 |
| `GET /api/headless/v1/content?path=` | 按规范路径命中已发布 CMS 页面（`contentBodyToBlocks` 转换 Puck/标准区块，含 `media_hero`/`image_cards`/`chips`/`media_text`/`cta_band`）；`/login`、`/account`、`/products*`、`/case-studies`、`/news` 由系统逻辑提供；缺失返回 404 |
| `GET /api/headless/v1/search?q=` | Drizzle 对已发布内容做标题/slug/正文检索，结果 URL 使用规范路径并排除内部页 |

实现细节：
- 纯转换逻辑在 `src/lib/headless-adapter.ts`（主题 tokens → `--hf-*`、`theme_json.css`/`blockSchema`/`translation` 配置映射、`header`/`footer` globals 映射、Puck blocks → 标准 blocks、`www-*` → 规范路径、路由构造与过滤），有 `headless-adapter.spec.ts` 覆盖；旧站 CSS 已通过 D1 迁移写入 CMS `theme_json.css`。
- `e2c-cms/webapp/src/index.ts` 已替换为薄入口，导入 vendored 加载框架 `webapp/src/framework/*`（来自本仓库 `1.03.011`）；
- `webapp/wrangler.jsonc` 使用标准环境变量：`HEADLESS_API_ORIGIN=https://mpapi.e2c-energy.com`、`HEADLESS_SITE=www`、`PUBLIC_ORIGIN=https://webapp.e2c-energy.com`、`SEO_INDEXING=true`。
- 客户端交互（移动端菜单、语言切换、搜索、表单反馈、popup/consent 配置、auth/commerce 入口）由框架受控脚本 `/hf-client.js` 与 `site.capabilities` 驱动；后端返回的 `custom_js` 不会被输出或执行。
- 翻译能力：`src/translation.ts`（SSR 页面翻译，可选 `TRANSLATION_API_TOKEN` / Workers AI）、`src/translation-client.ts`（客户端自动翻译脚本 `/hf-translation.js`）、`src/laker-iife.ts`（`/laker-translation.iife.js`，原 `@alaikis/translation-sdk` 浏览器包）；配置由 CMS `settings_json.translation` 下发。
