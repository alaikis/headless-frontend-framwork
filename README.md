# headless-frontend-framework

一个**零品牌硬编码的 Headless SSR 加载框架**：只负责加载规范 API、路由解析、标准区块渲染、SEO / GEO / ASO 输出、多语言、缓存与错误降级。任何实现 [Loading Standard v1](docs/headless-frontend-spec-v1.md) 的 headless 后端（e2c-cms、自建 CMS、ERP BFF 等）都可以直接加载完整 WebApp。

## 特性

- **纯加载壳**：品牌、路由、导航、Header/Footer globals、页面内容、主题 tokens、SEO 元数据全部来自后端 API；框架代码不写死任何站点页面。
- **标准加载规范 v1**：`/api/headless/v1/{site,routes,content,search}` + 统一 JSON envelope + 标准 blocks（含 `media_hero`/`image_cards`/`chips`/`media_text`/`cta_band`）+ 受控 `/hf-client.js` 交互模块。
- **SEO**：SSR 完整 HTML、canonical、hreflang、robots、Open Graph、Twitter、JSON-LD（Organization/WebSite/WebPage/Article/FAQ/MobileApplication）。
- **GEO**：`/llms.txt`、`/llms-full.txt`、结构化数据、语义化 HTML。
- **ASO**：Smart App Banner、Apple/Google 深度链接 meta、`/app.webmanifest`、`/.well-known/apple-app-site-association`、`/.well-known/assetlinks.json`。
- **运维能力**：多语言路径（`/{locale}/...`）、`Accept-Language` / cookie 协商、内存缓存与旧缓存降级、404/502 错误页、`/health`。
- **CMS 可配置主题/布局**：`theme.css`、`blockSchema`（variant/section/layout class 映射）、`translation` 配置均由 CMS API 下发；框架保留默认回退。
- **翻译**：可选 `translation` 配置，非英文 locale 注入原 `@alaikis/translation-sdk` 客户端翻译（`/laker-translation.iife.js` + `/hf-translation.js`，批量 `translateBatchUncached` + localStorage 缓存，不阻塞 SSR）；仅 `TRANSLATION_SSR_ENABLED=true` 时启用可选 SSR 翻译。
- **安全**：全字段 HTML 转义、URL 协议白名单、JSON-LD 转义、不执行后端 JS（`custom_js` 被忽略）。

## 快速开始

```bash
pnpm install
cp .env.example .env   # 配置 HEADLESS_API_ORIGIN 等（wrangler vars 亦可）
pnpm dev               # wrangler dev
pnpm typecheck
pnpm test
pnpm build:worker      # 生成 dist/ 可部署 Worker 包
```

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `HEADLESS_API_ORIGIN` | 必填 | 符合规范的 headless 后端 origin，例如 `https://cms.example.com` |
| `HEADLESS_SITE` | `default` | 传给后端的 `site` key |
| `HEADLESS_SPEC_VERSION` | `1.0` | 期望规范版本（`/health` 暴露） |
| `PUBLIC_ORIGIN` | 请求 origin | 用于 canonical / sitemap / hreflang 的公网 origin |
| `SEO_INDEXING` | `true` | `false` 时强制 `noindex,nofollow` 且 robots disallow |
| `HEADLESS_CACHE_TTL` | `60` | API 内存缓存秒数（仅 GET，404 不缓存） |
| `HEADLESS_TIMEOUT_MS` | `8000` | 后端请求超时 |
| `HEADLESS_LLMS_FULL_MAX_ROUTES` | `40` | `/llms-full.txt` 抓取页面上限 |

## 框架输出路由

| 路由 | 说明 |
|---|---|
| `GET /health` | 框架健康与版本信息 |
| `GET /robots.txt` | 机器人规则 + sitemap |
| `GET /sitemap.xml` | 多语言 sitemap + `hreflang` |
| `GET /llms.txt` / `/llms-full.txt` | GEO 内容索引（Markdown） |
| `GET /app.webmanifest` | ASO/PWA manifest |
| `GET /.well-known/apple-app-site-association` | iOS Universal Links（若后端提供） |
| `GET /.well-known/assetlinks.json` | Android App Links（若后端提供） |
| `GET /search?q=` | 可选后端搜索的 SSR 页面（noindex） |
| `GET /hf-client.js` | 受控客户端交互脚本（移动菜单、语言/表单反馈等，无任意脚本执行） |
| `GET /laker-translation.iife.js` | 原翻译 SDK 浏览器包（由 CMS `translation` 配置启用） |
| `GET /hf-translation.js` | 客户端自动翻译脚本（非英文 locale 注入） |
| `GET /*` | 其他路径：locale 协商 → 查 `/content` → 标准 blocks 渲染 |

## 仓库结构

```
src/
  app.ts             Hono 应用与路由（/health /sitemap /llms /search / SSR catch-all）
  client.ts          Headless API 客户端（envelope、超时、内存缓存、旧缓存降级）
  config.ts          环境变量解析与校验
  i18n.ts            locale 协商、路径本地化、cookie
  render-blocks.ts   标准区块渲染（hero/media_hero/rich_text/features/cta/cta_band/faq/gallery/media_text/image_cards/cards/chips/form）
  seo.ts             SEO/GEO/ASO：head、JSON-LD、sitemap、robots、llms、manifest
  shell.ts           SSR 文档壳（head/header globals/main/footer globals/app banner/受控脚本）
  theme.ts           tokens → CSS variables + 基础组件样式
  security.ts        转义、URL 白名单、JSON/XML 序列化
  version.ts         版本常量（由 bump 脚本维护）
docs/headless-frontend-spec-v1.md   标准加载规范 v1
schemas/headless-spec-v1.schema.json JSON Schema
test/framework.spec.ts              端到端单测（mock headless backend）
```

## 版本体系

- 版本格式：`major.minor.patch`，minor 两位、patch 三位，例如 `1.00.000`。
- 单一事实来源：`VERSION`、`package.json`、`src/version.ts`（测试会校验一致）。
- 升级：`node scripts/bump-version.mjs patch|minor|major`（或 `pnpm bump patch`）。
  - `patch`: `1.00.000 -> 1.00.001`
  - `minor`: `1.00.000 -> 1.01.000`
  - `major`: `1.00.000 -> 2.00.000`

## GitHub Actions

- `.github/workflows/ci.yml`：push / PR 时安装依赖、校验版本格式、`typecheck`、`test`、打包 Worker，并上传构建产物 artifact。
- `.github/workflows/release.yml`：
  - 触发：推送 `v*` tag（需与 `VERSION` 一致）或手动 `workflow_dispatch` 选择 `patch|minor|major`。
  - 手动触发时自动 bump `VERSION/package.json/src/version.ts`、提交到 `main`、打 `v<version>` tag 并 push。
  - 校验通过后构建 `dist/`，打包 `headless-frontend-framework-<version>.tar.gz/.zip`，创建 GitHub Release 并上传产物。
- 发布使用 `GITHUB_TOKEN`（workflow 已声明 `permissions: contents: write`）；如分支保护禁止直推 `main`，请使用 tag 触发方式或调整保护规则。

## 接入新的 headless 后端

1. 后端实现 `docs/headless-frontend-spec-v1.md` 的 `/site`、`/routes`、`/content`（可选 `/search`）。
2. 部署本框架，设置 `HEADLESS_API_ORIGIN` / `HEADLESS_SITE` / `PUBLIC_ORIGIN`。
3. 访问 `/health`、`/`、`/sitemap.xml`、`/llms.txt`、`/app.webmanifest` 做验收。
4. `e2c-cms` 已实现标准适配端点（`src/routes/headless.ts`，`/api/headless/v1/*`），且 `e2c-cms/webapp` 已切换为本框架的薄入口；详见规范第 7 节。

## License

MIT
