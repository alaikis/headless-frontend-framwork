const DEFAULT_TOKENS: Record<string, string> = {
  '--hf-color-bg': '#ffffff',
  '--hf-color-surface': '#f7f8f7',
  '--hf-color-surface-2': '#f7f8fa',
  '--hf-color-surface-3': '#eef0f2',
  '--hf-color-sidebar': '#ffffff',
  '--hf-color-text': '#161d19',
  '--hf-color-text-2': '#42454c',
  '--hf-color-text-3': '#6b6f80',
  '--hf-color-muted': '#5c6861',
  '--hf-color-brand': '#00b96b',
  '--hf-color-brand-strong': '#007a46',
  '--hf-color-brand-contrast': '#ffffff',
  '--hf-color-accent': '#e8590c',
  '--hf-color-border': '#dfe5e1',
  '--hf-radius': '12px',
  '--hf-font': 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  '--hf-max-width': '1120px',
  '--hf-shadow-card': '0 8px 24px rgba(0,0,0,.08)'
};

export const LEGACY_TOKEN_ALIASES: Record<string, string> = {
  '--brand': '--hf-color-brand',
  '--brand-strong': '--hf-color-brand-strong',
  '--accent': '--hf-color-accent',
  '--brand-primary': '--hf-color-brand',
  '--brand-primary-strong': '--hf-color-brand-strong',
  '--brand-accent': '--hf-color-accent',
  '--surface': '--hf-color-surface',
  '--surface-1': '--hf-color-surface',
  '--surface-2': '--hf-color-surface-2',
  '--surface-3': '--hf-color-surface-3',
  '--surface-card': '--hf-color-surface',
  '--surface-page': '--hf-color-bg',
  '--text': '--hf-color-text',
  '--text-1': '--hf-color-text',
  '--text-2': '--hf-color-text-2',
  '--text-3': '--hf-color-text-3',
  '--text-primary': '--hf-color-text',
  '--text-secondary': '--hf-color-text-2',
  '--text-tertiary': '--hf-color-text-3',
  '--text-link': '--hf-color-brand-strong',
  '--border': '--hf-color-border',
  '--border-color': '--hf-color-border',
  '--border-strong': '--hf-color-border',
  '--border-subdued': '--hf-color-border',
  '--shadow-card': '--hf-shadow-card',
  '--radius': '--hf-radius',
  '--font-family': '--hf-font'
};

export function sanitizeThemeToken(name: string, value: string | number): [string, string] | null {
  const tokenName = String(name).trim();
  if (!/^--[a-zA-Z0-9_-]{1,64}$/.test(tokenName)) return null;
  const tokenValue = String(value).trim();
  if (!tokenValue || tokenValue.length > 200) return null;
  if (/[;{}<>]|url\s*\(|expression\s*\(|javascript:/i.test(tokenValue)) return null;
  return [tokenName, tokenValue];
}

export function buildThemeCss(tokens: Record<string, string | number> | undefined, customCss?: string): string {
  const merged: Record<string, string> = { ...DEFAULT_TOKENS };
  for (const [name, value] of Object.entries(tokens ?? {})) {
    const safe = sanitizeThemeToken(name, value);
    if (safe) merged[safe[0]] = safe[1];
  }
  const aliases: Record<string, string> = {
    '--brand-primary-subdued': 'color-mix(in srgb, var(--hf-color-brand) 10%, var(--hf-color-surface))'
  };
  for (const [alias, target] of Object.entries(LEGACY_TOKEN_ALIASES)) {
    if (merged[target]) aliases[alias] = `var(${target})`;
  }
  const vars = Object.entries({ ...merged, ...aliases })
    .map(([key, value]) => `${key}:${value}`)
    .join(';');
  let custom = '';
  if (typeof customCss === 'string' && customCss.trim()) {
    custom = customCss
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/expression\s*\(|javascript:/gi, '')
      .slice(0, 120000);
  }
  return `:root{${vars}}${BASE_CSS}${custom}`;
}

export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--hf-color-bg);color:var(--hf-color-text);font-family:var(--hf-font);line-height:1.65;font-size:16px}
a{color:var(--hf-color-brand);text-decoration:none}
a:hover{text-decoration:underline}
img{max-width:100%;height:auto;display:block}
.hf-shell-header{border-bottom:1px solid var(--hf-color-border);background:var(--hf-color-bg);position:sticky;top:0;z-index:20}
.hf-container{max-width:var(--hf-max-width);margin:0 auto;padding:0 20px}
.hf-header-inner{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:64px;flex-wrap:wrap}
.hf-brand{font-weight:800;font-size:20px;color:var(--hf-color-text);text-decoration:none;letter-spacing:-.02em}
.hf-header-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.hf-utility-link{font-size:13px;font-weight:600;color:var(--hf-color-text-2);text-decoration:none}
.hf-utility-link:hover{color:var(--hf-color-brand)}
.hf-btn-primary{background:var(--hf-color-brand);color:var(--hf-color-brand-contrast)}
.hf-lang{position:relative;font-size:13px}
.hf-lang>summary{cursor:pointer;list-style:none;padding:6px 10px;border:1px solid var(--hf-color-border);border-radius:999px;color:var(--hf-color-text);font-weight:600}
.hf-lang>summary::-webkit-details-marker{display:none}
.hf-lang-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:130px;padding:6px;display:flex;flex-direction:column;gap:4px;background:var(--hf-color-surface);border:1px solid var(--hf-color-border);border-radius:10px;box-shadow:var(--hf-shadow-card);z-index:40}
.hf-lang-menu a{padding:6px 10px;border-radius:6px;color:var(--hf-color-text)}
.hf-lang-menu a[aria-current="true"]{background:var(--hf-color-surface-2);color:var(--hf-color-brand);font-weight:700}
.hf-nav{display:flex;gap:18px;align-items:center;flex-wrap:wrap}
.hf-nav-item{position:relative}
.hf-nav a{color:var(--hf-color-text);font-size:14px;font-weight:600}
.hf-nav a[aria-current="page"]{color:var(--hf-color-brand)}
.hf-nav-children{display:none;position:absolute;left:0;top:calc(100% + 8px);min-width:220px;padding:8px;flex-direction:column;gap:2px;background:var(--hf-color-surface);border:1px solid var(--hf-color-border);border-radius:10px;box-shadow:var(--hf-shadow-card);z-index:30}
.hf-nav-children a{padding:7px 10px;border-radius:6px;font-size:13px;font-weight:500;color:var(--hf-color-text-2)}
.hf-nav-item:hover>.hf-nav-children,.hf-nav-item:focus-within>.hf-nav-children{display:flex}
.hf-mobile-details{display:none}
.hf-mobile-toggle{display:inline-flex;align-items:center;padding:8px 12px;border:1px solid var(--hf-color-border);border-radius:8px;background:var(--hf-color-bg);color:var(--hf-color-text);font-size:13px;font-weight:700;cursor:pointer;list-style:none}
.hf-mobile-toggle::-webkit-details-marker{display:none}
.hf-mobile-panel{display:flex;flex-direction:column;gap:12px;padding:12px 0 6px}
.hf-mobile-nav{display:flex;flex-direction:column;gap:6px}
.hf-mobile-nav-item>a{display:block;padding:8px 0;font-size:15px;font-weight:700;color:var(--hf-color-text)}
.hf-mobile-nav-children{display:flex;flex-direction:column;gap:4px;padding-left:12px;border-left:2px solid var(--hf-color-border)}
.hf-mobile-nav-children a{display:block;padding:5px 0;font-size:13px;color:var(--hf-color-text-2)}
.hf-mobile-actions{display:flex;flex-direction:column;gap:8px}
.hf-mobile-details[open] .hf-mobile-panel{display:flex}
.hf-main{min-height:60vh;padding:32px 0 64px}
.hf-article{max-width:var(--hf-max-width);margin:0 auto;padding:0 20px}
.hf-page-title{font-size:clamp(28px,5vw,48px);line-height:1.12;margin:0 0 24px;letter-spacing:-.03em}
.hf-hero{padding:40px 0;border-radius:var(--hf-radius);background:var(--hf-color-surface);margin-bottom:28px}
.hf-hero-inner{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:28px;align-items:center}
.hf-hero-no-image .hf-hero-inner{grid-template-columns:1fr}
.hf-eyebrow{font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--hf-color-brand);margin:0 0 10px}
.hf-hero h1,.hf-hero h2{font-size:clamp(30px,5.2vw,52px);line-height:1.08;margin:0 0 14px;letter-spacing:-.03em}
.hf-lead{font-size:17px;color:var(--hf-color-muted);margin:0 0 20px}
.hf-actions{display:flex;gap:10px;flex-wrap:wrap}
.hf-btn{display:inline-flex;align-items:center;justify-content:center;padding:11px 20px;border-radius:10px;background:var(--hf-color-brand);color:var(--hf-color-brand-contrast);font-weight:700;font-size:14px;text-decoration:none;border:1px solid transparent}
.hf-btn:hover{text-decoration:none;opacity:.92}
.hf-btn-secondary{background:transparent;color:var(--hf-color-text);border-color:var(--hf-color-border)}
.hf-section{padding:30px 0}
.hf-section h2{font-size:clamp(22px,3.4vw,32px);letter-spacing:-.02em;margin:0 0 16px}
.hf-grid{display:grid;grid-template-columns:repeat(var(--hf-cols,3),minmax(0,1fr));gap:18px}
.hf-card{border:1px solid var(--hf-color-border);border-radius:var(--hf-radius);padding:20px;background:var(--hf-color-bg)}
.hf-card h3{font-size:17px;margin:0 0 8px}
.hf-card p{margin:0;color:var(--hf-color-muted);font-size:14px}
.hf-card img{border-radius:8px;margin-bottom:12px;width:100%;object-fit:cover;aspect-ratio:16/10}
.hf-media-text{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px;align-items:center}
.hf-media-text img{border-radius:var(--hf-radius);width:100%;height:auto}
.hf-media-text.hf-reverse .hf-media-text-body{order:-1}
.hf-section--glass{background:var(--hf-color-surface-2);border-radius:var(--hf-radius);padding:32px 24px;margin-bottom:24px}
.hf-section--muted{background:var(--hf-color-surface-2);border-radius:var(--hf-radius);padding:32px 24px;margin-bottom:24px}
.hf-media-hero{position:relative;overflow:hidden;border-radius:var(--hf-radius);background:var(--hf-color-surface-2);margin-bottom:28px;padding:48px 0}
.hf-media-hero-inner{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:28px;align-items:center}
.hf-media-hero h1{font-size:clamp(32px,5.5vw,56px);line-height:1.06;letter-spacing:-.03em;margin:0 0 14px}
.hf-media-hero-media{border-radius:var(--hf-radius);overflow:hidden}
.hf-media-hero-video,.hf-media-hero-image{width:100%;height:auto;display:block;border-radius:var(--hf-radius);object-fit:cover}
.hf-kicker{font-size:13px;font-weight:700;color:var(--hf-color-brand-strong);margin:0 0 8px;letter-spacing:.02em}
.hf-hero-stats{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:18px 0 0;padding:0}
.hf-hero-stats li{padding:6px 12px;border-radius:999px;border:1px solid var(--hf-color-border);background:var(--hf-color-surface);font-size:12px;color:var(--hf-color-text-2)}
.hf-media-hero--immersive{background:var(--hf-color-surface-3)}
.hf-media-hero--immersive .hf-media-hero-inner{min-height:420px}
.hf-compact{padding:30px 0}
.hf-fade-bottom::after{content:"";display:block;height:1px;margin-top:12px;background:linear-gradient(90deg,var(--hf-color-border),transparent)}
.hf-image-cards .hf-lead{margin-bottom:18px}
.hf-card-eyebrow{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--hf-color-brand);margin:0 0 6px}
.hf-card-subtitle{font-size:13px;color:var(--hf-color-text-2);margin:0 0 8px}
.hf-card-actions{margin-top:12px;gap:8px}
.hf-chips .hf-lead{margin-bottom:16px}
.hf-chip-list{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:0 0 18px;padding:0}
.hf-chip{padding:8px 14px;border-radius:999px;border:1px solid var(--hf-color-border);background:var(--hf-color-surface);font-size:13px;font-weight:600;color:var(--hf-color-text)}
.hf-chip a{color:inherit}
.hf-section--muted .hf-chip,.hf-chips .hf-chip{background:var(--hf-color-bg)}
.hf-media-text-section .hf-media-text{gap:32px}
.hf-media-text-body .hf-eyebrow{margin-bottom:8px}
.hf-media-text-body h2{font-size:clamp(24px,3.4vw,34px);line-height:1.15;letter-spacing:-.02em;margin:0 0 14px}
.hf-media-text-body p{color:var(--hf-color-text-2);margin:0 0 12px}
.hf-bullets{margin:0 0 14px;padding-left:18px;color:var(--hf-color-text-2)}
.hf-bullets li{margin-bottom:6px}
.hf-note,.hf-footnote{font-size:12px;color:var(--hf-color-text-3);margin:0 0 8px}
.hf-section-header{margin-bottom:16px}
.hf-section-header h2{font-size:clamp(24px,3.4vw,34px);margin:0 0 8px}
.hf-cta-band{position:relative;overflow:hidden;border-radius:var(--hf-radius);padding:42px 28px;background:var(--hf-color-surface-2);text-align:center}
.hf-cta-band-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.18;pointer-events:none}
.hf-cta-band-inner{position:relative;z-index:1;max-width:760px;margin:0 auto}
.hf-cta-band h2{font-size:clamp(24px,4vw,38px);line-height:1.12;letter-spacing:-.02em;margin:0 0 10px}
.hf-cta-band p{color:var(--hf-color-text-2);margin:0 auto 18px;max-width:60ch}
.hf-cta-band .hf-actions{justify-content:center}
.hf-cta-band--immersive-bottom{background:var(--hf-color-surface-3)}
.hf-block-unknown{padding:12px 14px;margin:12px 0;border:1px dashed var(--hf-color-border);border-radius:10px;font-size:12px;color:var(--hf-color-text-3)}
.hf-prose p{margin:0 0 14px}
.hf-faq details{border:1px solid var(--hf-color-border);border-radius:10px;padding:12px 16px;margin-bottom:8px;background:var(--hf-color-bg)}
.hf-faq summary{font-weight:700;cursor:pointer}
.hf-faq p{margin:8px 0 0;color:var(--hf-color-muted)}
.hf-gallery{display:grid;grid-template-columns:repeat(var(--hf-cols,3),minmax(0,1fr));gap:12px}
.hf-gallery figure{margin:0}
.hf-gallery img{border-radius:10px;width:100%;aspect-ratio:4/3;object-fit:cover}
.hf-gallery figcaption{font-size:12px;color:var(--hf-color-muted);margin-top:6px}
.hf-cta{padding:34px;border-radius:var(--hf-radius);background:var(--hf-color-surface);text-align:center}
.hf-cta p{color:var(--hf-color-muted);margin:0 auto 18px;max-width:56ch}
.hf-app-banner{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px;margin:0 auto 18px;max-width:var(--hf-max-width);border:1px solid var(--hf-color-border);border-radius:12px;background:var(--hf-color-surface);flex-wrap:wrap}
.hf-app-banner strong{display:block;font-size:14px}
.hf-app-banner span{font-size:12px;color:var(--hf-color-muted)}
.hf-app-banner-links{display:flex;gap:8px;flex-wrap:wrap}
.hf-app-banner-links a{padding:7px 12px;border-radius:8px;background:var(--hf-color-brand);color:var(--hf-color-brand-contrast);font-size:12px;font-weight:700}
.hf-shell-footer{border-top:1px solid var(--hf-color-border);padding:28px 0 36px;color:var(--hf-color-muted);font-size:13px}
.hf-footer-brand{margin-bottom:18px;color:var(--hf-color-text-2)}
.hf-footer-brand strong{display:block;font-size:17px;color:var(--hf-color-text);margin-bottom:4px}
.hf-footer-brand p{margin:0;max-width:60ch}
.hf-footer-cta{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px}
.hf-footer-columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:20px;margin-bottom:18px}
.hf-footer-columns h3{font-size:13px;color:var(--hf-color-text);margin:0 0 8px}
.hf-footer-columns a{display:block;color:var(--hf-color-muted);margin-bottom:4px}
.hf-footer-links{display:flex;gap:14px;flex-wrap:wrap}
.hf-footer-links a{color:var(--hf-color-muted)}
.hf-footer-bottom{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;border-top:1px solid var(--hf-color-border);padding-top:14px;align-items:center}
.hf-error{max-width:640px;margin:64px auto;text-align:center;padding:0 20px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.hf-error h1{font-size:32px;margin:0 0 10px}
.hf-error p{color:var(--hf-color-muted)}
.hf-search-form{display:flex;gap:10px;margin:20px 0 24px;flex-wrap:wrap}
.hf-search-form input{flex:1;min-width:200px;padding:10px 14px;border:1px solid var(--hf-color-border);border-radius:10px;background:var(--hf-color-bg);color:var(--hf-color-text);font:inherit}
.hf-search-result{padding:14px 0;border-bottom:1px solid var(--hf-color-border)}
.hf-search-result h2{font-size:18px;margin:0 0 4px}
.hf-search-result p{margin:0;color:var(--hf-color-muted);font-size:14px}
.hf-form{display:grid;gap:14px;max-width:640px;margin:0 0 16px}
.hf-field{display:grid;gap:6px;font-size:13px;font-weight:600;color:var(--hf-color-text)}
.hf-field input,.hf-field textarea,.hf-field select{width:100%;padding:10px 12px;border:1px solid var(--hf-color-border);border-radius:10px;background:var(--hf-color-bg);color:var(--hf-color-text);font:inherit;font-weight:400}
.hf-field input:focus,.hf-field textarea:focus,.hf-field select:focus{outline:2px solid var(--hf-color-brand);outline-offset:1px;border-color:var(--hf-color-brand)}
.hf-notice{padding:12px 16px;margin:0 0 18px;border-radius:10px;border:1px solid var(--hf-color-border);background:var(--hf-color-surface);font-size:14px}
.hf-notice--error{border-color:#e02d2d;background:#fdecec;color:#a12020}
.site-brand{display:inline-flex;align-items:center;gap:9px;flex:0 0 auto;line-height:0;text-decoration:none;padding:2px 0}
.site-brand-logo{display:block;height:40px;width:auto;max-width:190px;object-fit:contain;transition:opacity .2s ease,transform .2s ease}
.site-brand:hover .site-brand-logo{opacity:.86;transform:translateY(-1px)}
.site-brand-mark{display:inline-flex;align-items:center;justify-content:center;width:42px;height:26px;flex:0 0 auto;color:var(--hf-color-text)}
.site-brand-mark svg{display:block;width:100%;height:100%}
.site-brand-mark--footer{width:30px;height:18px}
.hf-footer-brand-row{display:inline-flex;align-items:center;gap:8px}
.hf-route-progress{position:fixed;left:0;right:0;top:0;height:2px;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .15s ease;overflow:hidden}
.hf-route-progress::before{content:"";display:block;height:100%;width:32%;background:var(--hf-color-brand);opacity:.85;transform:translateX(-130%)}
body.hf-navigating .hf-route-progress,body.hf-translating .hf-route-progress{opacity:1}
body.hf-navigating .hf-route-progress::before,body.hf-translating .hf-route-progress::before{animation:hf-route-loading 1.1s ease-in-out infinite}
@keyframes hf-route-loading{0%{transform:translateX(-130%)}100%{transform:translateX(390%)}}
@media(prefers-reduced-motion:reduce){.hf-route-progress::before{animation:none!important;transform:none;width:100%;opacity:.6}}
@media(max-width:760px){.hf-desktop-nav,.hf-header-actions{display:none}.hf-mobile-details{display:block;width:100%}.hf-header-inner{justify-content:space-between}.hf-hero-inner,.hf-media-hero-inner,.hf-media-text{grid-template-columns:1fr}.hf-media-text.hf-reverse .hf-media-text-body{order:0}.hf-grid,.hf-gallery{grid-template-columns:1fr 1fr}}
@media(max-width:480px){.hf-grid,.hf-gallery{grid-template-columns:1fr}.hf-nav{gap:12px}.hf-hero{padding:26px 0}}
.hero-immersive.hf-hero-fullscreen{min-height:100vh;display:flex;align-items:center;padding:96px 0}
.hf-hero-fullscreen .hf-media-hero-inner,.hf-hero-fullscreen>.container{width:100%}
.hf-hero-brands{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:34px;max-width:880px}
.hf-hero-brand{display:flex;flex-direction:column;gap:4px;padding:14px 16px;border:1px solid rgba(255,255,255,.22);border-radius:12px;background:rgba(255,255,255,.08);color:#fff;text-decoration:none;backdrop-filter:blur(8px)}
.hf-hero-brand strong{font-size:18px;font-weight:800;letter-spacing:-.01em}
.hf-hero-brand span{font-size:11.5px;line-height:1.4;color:rgba(255,255,255,.8)}
.hf-hero-brand img{height:20px;width:auto;max-width:120px;object-fit:contain;align-self:flex-start}
.hf-brand-wall{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.hf-brand-card{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:26px 22px;border:1px solid var(--hf-color-border);border-radius:14px;background:var(--hf-color-surface);color:var(--hf-color-text);text-decoration:none;transition:border-color .16s ease,box-shadow .16s ease}
.hf-brand-card:hover{border-color:var(--hf-color-brand);box-shadow:0 8px 24px rgba(0,0,0,.06)}
.hf-brand-card p{margin:0;font-size:13px;color:var(--hf-color-text-2)}
.hf-brand-wordmark{font-size:26px;font-weight:800;letter-spacing:-.03em;color:var(--hf-color-text)}
.hf-brand-role{display:inline-flex;padding:4px 10px;border-radius:999px;background:var(--hf-color-surface-2);color:var(--hf-color-brand-strong);font-size:11.5px;font-weight:700}
.hf-brand-logo{height:40px;width:auto;max-width:160px;object-fit:contain}
.hf-product-grid{display:grid;grid-template-columns:repeat(var(--hf-product-cols,4),minmax(0,1fr));gap:16px}
.hf-product-card{display:flex;flex-direction:column;border:1px solid var(--hf-color-border);border-radius:14px;background:var(--hf-color-surface);overflow:hidden;transition:border-color .16s ease,box-shadow .16s ease}
.hf-product-card:hover{border-color:var(--hf-color-brand);box-shadow:0 10px 24px rgba(0,0,0,.07)}
.hf-product-media{display:block;aspect-ratio:4/3;background:var(--hf-color-surface-2);overflow:hidden}
.hf-product-media img{width:100%;height:100%;object-fit:cover;display:block}
.hf-product-placeholder{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:32px;font-weight:800;color:var(--hf-color-text-3)}
.hf-product-placeholder--large{aspect-ratio:4/3}
.hf-product-body{padding:16px;display:flex;flex-direction:column;gap:6px;flex:1}
.hf-product-body h3{margin:0;font-size:15px;line-height:1.35}
.hf-product-body h3 a{color:inherit;text-decoration:none}
.hf-product-body p{margin:0;font-size:12.5px;color:var(--hf-color-text-2);line-height:1.5}
.hf-product-link{margin-top:auto;font-size:12px;font-weight:700;color:var(--hf-color-brand-strong);text-decoration:none}
.hf-product-detail{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:34px;align-items:start}
.hf-product-main-image{width:100%;max-height:520px;object-fit:contain;background:var(--hf-color-surface-2);border:1px solid var(--hf-color-border);border-radius:14px;padding:18px}
.hf-product-thumbs{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.hf-product-thumb{width:68px;height:52px;padding:0;border:1px solid var(--hf-color-border);border-radius:8px;background:var(--hf-color-surface);overflow:hidden;cursor:pointer}
.hf-product-thumb.is-active,.hf-product-thumb:hover{border-color:var(--hf-color-brand)}
.hf-product-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.hf-product-info h1{margin:6px 0 4px;font-size:clamp(26px,3.2vw,38px);line-height:1.12;letter-spacing:-.02em}
.hf-product-model{margin:0 0 16px;color:var(--hf-color-text-3);font-size:13px}
.hf-product-back{margin:0 0 14px;font-size:13px}
.hf-product-back a{color:var(--hf-color-brand-strong);text-decoration:none;font-weight:600}
.hf-product-description{margin:0 0 14px;color:var(--hf-color-text-2);font-size:14px;line-height:1.6}
.hf-product-description p{margin:0 0 8px}
.hf-product-highlights{margin:0 0 16px;padding-left:18px;color:var(--hf-color-text-2);font-size:14px;line-height:1.6}
.hf-product-categories{display:grid;grid-template-columns:repeat(var(--hf-product-cols,3),minmax(0,1fr));gap:14px}
.hf-product-category{display:flex;flex-direction:column;gap:6px;padding:18px;border:1px solid var(--hf-color-border);border-radius:14px;background:var(--hf-color-surface);color:inherit;text-decoration:none}
.hf-product-category:hover{border-color:var(--hf-color-brand);box-shadow:0 8px 24px rgba(0,0,0,.06)}
.hf-product-category h3{margin:0;font-size:16px}
.hf-product-category p{margin:0;font-size:12.5px;color:var(--hf-color-text-2)}
.hf-product-category .hf-product-link{margin-top:4px}
.hf-product-grid-more{justify-content:center;margin-top:20px}
.hf-pagination{display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:32px}
.hf-pagination-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px}
.hf-pager-pages{display:flex;align-items:center;gap:6px}
.hf-pager-btn{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border:1px solid var(--hf-color-border);border-radius:999px;background:var(--hf-color-surface);color:var(--hf-color-text);font-size:13px;font-weight:600;text-decoration:none;transition:border-color .2s ease,color .2s ease,background .2s ease}
.hf-pager-btn:hover{border-color:var(--hf-color-brand);color:var(--hf-color-brand-strong);background:rgba(0,185,107,.06)}
.hf-pager-btn.is-disabled{opacity:.45;cursor:not-allowed;pointer-events:none}
.hf-pager-page{display:inline-flex;align-items:center;justify-content:center;min-width:38px;height:38px;padding:0 10px;border:1px solid var(--hf-color-border);border-radius:999px;background:var(--hf-color-surface);color:var(--hf-color-text);font-size:13.5px;font-weight:700;text-decoration:none;transition:border-color .2s ease,color .2s ease,background .2s ease}
.hf-pager-page:hover{border-color:var(--hf-color-brand);color:var(--hf-color-brand-strong);background:rgba(0,185,107,.06)}
.hf-pager-page.is-active{background:var(--hf-color-brand);border-color:var(--hf-color-brand);color:#fff;cursor:default}
.hf-pager-gap{color:var(--hf-color-text-3);padding:0 2px}
.hf-pager-info{margin:0;font-size:12.5px;color:var(--hf-color-text-2)}
.hf-content-grid{display:grid;grid-template-columns:repeat(var(--hf-card-cols,3),minmax(0,1fr));gap:20px;margin-top:8px}
.hf-content-card{display:flex;flex-direction:column;border:1px solid var(--hf-color-border);border-radius:20px;overflow:hidden;background:var(--hf-color-surface);box-shadow:0 12px 32px rgba(8,45,30,.06);transition:transform .3s ease,box-shadow .3s ease,border-color .3s ease}
.hf-content-card:hover{transform:translateY(-5px);box-shadow:0 24px 56px rgba(8,45,30,.12);border-color:rgba(0,185,107,.32)}
.hf-content-card-media{display:block;aspect-ratio:16/9;overflow:hidden;background:var(--hf-color-surface-2)}
.hf-content-card-media img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .7s cubic-bezier(.22,.61,.36,1)}
.hf-content-card:hover .hf-content-card-media img{transform:scale(1.05)}
.hf-content-card-body{display:flex;flex-direction:column;gap:8px;padding:20px 22px 22px;flex:1}
.hf-content-card-date{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--hf-color-brand-strong)}
.hf-content-card-body h3{margin:0;font-size:18px;line-height:1.3}
.hf-content-card-body h3 a{color:inherit;text-decoration:none}
.hf-content-card-body p{margin:0;font-size:13.5px;line-height:1.55;color:var(--hf-color-text-2)}
.hf-content-card-link{margin-top:auto;padding-top:4px;font-size:13px;font-weight:700;color:var(--hf-color-brand-strong);text-decoration:none}
.hf-content-card-link:hover{text-decoration:underline}
@media(max-width:900px){.hf-content-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){.hf-content-grid{grid-template-columns:1fr}}
.hf-spec-table{width:100%;border-collapse:collapse;margin:0 0 20px;border:1px solid var(--hf-color-border);border-radius:10px;overflow:hidden}
.hf-spec-table th,.hf-spec-table td{padding:10px 12px;border-bottom:1px solid var(--hf-color-border);font-size:13px;text-align:left;vertical-align:top}
.hf-spec-table tr:last-child th,.hf-spec-table tr:last-child td{border-bottom:0}
.hf-spec-table th{width:38%;background:var(--hf-color-surface-2);color:var(--hf-color-text-2);font-weight:600}
.hf-product-actions,.hf-product-resources{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.hf-map-embed{margin-top:16px;border:1px solid var(--hf-color-border);border-radius:14px;overflow:hidden;background:var(--hf-color-surface-2)}
.hf-map-embed iframe{display:block;width:100%;height:320px;border:0}
.hf-muted-note{margin:0;font-size:13px;color:var(--hf-color-text-3)}
.hf-lead-modal[hidden],.hf-cookie-banner[hidden]{display:none}
.hf-lead-modal{position:fixed;inset:0;z-index:2147482500;display:grid;place-items:center;padding:18px}
.hf-lead-backdrop{position:absolute;inset:0;background:rgba(8,18,38,.55);backdrop-filter:blur(3px)}
.hf-lead-dialog{position:relative;z-index:1;width:min(560px,100%);max-height:92vh;overflow:auto;padding:26px;border-radius:16px;background:var(--hf-color-surface);border:1px solid var(--hf-color-border);box-shadow:0 24px 64px rgba(0,0,0,.22)}
.hf-lead-dialog h2{margin:4px 0 14px;font-size:24px;letter-spacing:-.02em}
.hf-lead-close{position:absolute;right:14px;top:12px;width:32px;height:32px;border:0;border-radius:50%;background:var(--hf-color-surface-2);color:var(--hf-color-text);font-size:20px;line-height:1;cursor:pointer}
.hf-lead-form .form-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.hf-lead-form label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;color:var(--hf-color-text-2)}
.hf-lead-form input,.hf-lead-form textarea{width:100%;padding:9px 11px;border:1px solid var(--hf-color-border);border-radius:8px;font:inherit;font-size:13px;background:var(--hf-color-surface);color:var(--hf-color-text)}
.hf-lead-form button{margin-top:12px}
body.hf-modal-open{overflow:hidden}
.hf-whatsapp{position:fixed;right:18px;bottom:18px;z-index:2147482000;display:flex;flex-direction:column;align-items:flex-end;gap:8px}
.hf-whatsapp-toggle{width:46px;height:46px;border-radius:50%;border:0;background:#25d366;color:#fff;font-weight:800;font-size:13px;box-shadow:0 8px 20px rgba(0,0,0,.18);cursor:pointer}
.hf-whatsapp-menu{display:none;flex-direction:column;gap:6px;padding:10px;border-radius:12px;background:var(--hf-color-surface);border:1px solid var(--hf-color-border);box-shadow:0 12px 32px rgba(0,0,0,.14)}
.hf-whatsapp.is-open .hf-whatsapp-menu{display:flex}
.hf-whatsapp-link{padding:8px 12px;border-radius:8px;font-size:12px;font-weight:600;color:var(--hf-color-text);text-decoration:none;white-space:nowrap}
.hf-whatsapp-link:hover{background:var(--hf-color-surface-2)}
.hf-cookie-banner{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147482200;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:14px 18px;border-radius:12px;border:1px solid var(--hf-color-border);background:var(--hf-color-surface);box-shadow:0 14px 40px rgba(0,0,0,.16)}
.hf-cookie-banner p{margin:0;font-size:12.5px;line-height:1.5;color:var(--hf-color-text-2);max-width:70ch}
.hf-cookie-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.hf-cookie-settings{font-size:12px;color:var(--hf-color-text-2)}
.hf-motion [data-hf-reveal]{opacity:0;transform:translateY(22px);transition:opacity .7s cubic-bezier(.22,.61,.36,1),transform .7s cubic-bezier(.22,.61,.36,1);will-change:opacity,transform}
.hf-motion [data-hf-reveal].is-inview{opacity:1;transform:none}
.hero-immersive{--hf-mx:0;--hf-my:0}
.hero-immersive[data-hf-anim="off"] .hero-3d{display:none}
.hero-immersive[data-hf-anim="subtle"] .hero-3d-orb--b,.hero-immersive[data-hf-anim="subtle"] .hero-3d-cube{display:none}
.hero-3d-parallax{position:absolute;inset:0;transform:translate3d(calc(var(--hf-mx) * -16px),calc(var(--hf-my) * -10px),0);transition:transform .3s ease-out;will-change:transform}
.hero-3d-cube{position:absolute;right:12%;top:26%;width:120px;height:120px;transform-style:preserve-3d;animation:hfCubeSpin 18s linear infinite}
.hero-3d-cube-face{position:absolute;inset:0;border:1px solid rgba(120,255,196,.42);background:linear-gradient(135deg,rgba(0,185,107,.22),rgba(255,255,255,.04));box-shadow:inset 0 0 28px rgba(0,185,107,.24);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.hero-3d-cube-face--front{transform:translateZ(60px)}
.hero-3d-cube-face--back{transform:rotateY(180deg) translateZ(60px)}
.hero-3d-cube-face--right{transform:rotateY(90deg) translateZ(60px)}
.hero-3d-cube-face--left{transform:rotateY(-90deg) translateZ(60px)}
.hero-3d-cube-face--top{transform:rotateX(90deg) translateZ(60px)}
.hero-3d-cube-face--bottom{transform:rotateX(-90deg) translateZ(60px)}
@keyframes hfCubeSpin{0%{transform:rotateX(-18deg) rotateY(0deg)}100%{transform:rotateX(-18deg) rotateY(360deg)}}
.hero-scroll{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);display:inline-flex;flex-direction:column;align-items:center;gap:8px;padding:8px 14px;border:0;border-radius:999px;background:rgba(255,255,255,.1);color:rgba(255,255,255,.86);font-size:11px;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);z-index:2}
.hero-scroll i{display:block;width:1px;height:26px;background:linear-gradient(to bottom,rgba(255,255,255,.9),transparent);animation:hfScrollCue 1.8s ease-in-out infinite}
@keyframes hfScrollCue{0%,100%{transform:translateY(0);opacity:.9}50%{transform:translateY(6px);opacity:.35}}
.hf-cta-badges{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 0}
.hf-cta-badges span{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.26);background:rgba(255,255,255,.1);font-size:12px;font-weight:600;color:inherit;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.hf-cta-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:16px 0 4px}
.hf-cta-stats div{display:flex;flex-direction:column;gap:2px;padding:12px 14px;border:1px solid var(--hf-color-border);border-radius:12px;background:var(--hf-color-surface-2)}
.hf-cta-stats strong{font-size:20px;font-weight:800;letter-spacing:-.02em;color:var(--hf-color-brand)}
.hf-cta-stats span{font-size:11.5px;line-height:1.35;color:var(--hf-color-text-2)}
.hf-story-grid{display:grid;grid-template-columns:repeat(var(--hf-story-cols,3),minmax(0,1fr));gap:18px;margin-top:8px}
.hf-story-card{display:flex;flex-direction:column;gap:12px;min-width:0}
.hf-story-media{position:relative;display:block;width:100%;aspect-ratio:9/16;padding:0;border:1px solid var(--hf-color-border);border-radius:18px;overflow:hidden;background:#07251b;cursor:pointer;text-align:left}
.hf-story-poster{width:100%;height:100%;object-fit:cover;display:block;transition:transform .8s cubic-bezier(.22,.61,.36,1)}
.hf-story-card:hover .hf-story-poster{transform:scale(1.05)}
.hf-story-fallback{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:44px;font-weight:800;color:rgba(255,255,255,.85);background:radial-gradient(circle at 30% 25%,rgba(0,185,107,.55),rgba(7,37,27,.96))}
.hf-story-shade{position:absolute;inset:0;background:linear-gradient(to top,rgba(3,20,14,.86) 0%,rgba(3,20,14,.18) 46%,rgba(3,20,14,.05) 100%)}
.hf-story-play{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center;box-shadow:0 12px 30px rgba(0,0,0,.28);transition:transform .3s ease}
.hf-story-card:hover .hf-story-play{transform:scale(1.08)}
.hf-story-play i{display:block;width:0;height:0;margin-left:3px;border-style:solid;border-width:8px 0 8px 13px;border-color:transparent transparent transparent #07251b}
.hf-story-duration{position:absolute;right:10px;top:10px;padding:4px 9px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:11px;font-weight:600;letter-spacing:.02em}
.hf-story-badge{position:absolute;left:10px;top:10px;padding:4px 9px;border-radius:999px;background:var(--hf-color-brand);color:#fff;font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.hf-story-body{display:flex;flex-direction:column;gap:4px}
.hf-story-body h3{margin:0;font-size:16px;line-height:1.3}
.hf-story-body p{margin:0;font-size:13px;line-height:1.5;color:var(--hf-color-text-2)}
.hf-story-link{margin-top:2px;font-size:12.5px;font-weight:700;color:var(--hf-color-brand-strong);text-decoration:none}
.hf-story-link:hover{text-decoration:underline}
.hf-story-dialog{position:fixed;inset:0;z-index:2147482300;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(2,12,9,.78);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.hf-story-dialog-card{position:relative;display:flex;flex-direction:column;width:min(920px,100%);max-height:88vh;overflow:hidden;border-radius:20px;background:var(--hf-color-surface);box-shadow:0 30px 90px rgba(0,0,0,.4)}
.hf-story-dialog-media-wrap{background:#041a12;display:flex;align-items:center;justify-content:center;min-height:220px}
.hf-story-dialog-media{display:block;width:100%;max-height:62vh;object-fit:contain;background:#041a12}
.hf-story-dialog-close{position:absolute;right:12px;top:12px;z-index:2;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:20px;line-height:1;cursor:pointer}
.hf-story-dialog-body{padding:16px 20px 20px;display:flex;flex-direction:column;gap:6px}
.hf-story-dialog-body h3{margin:0;font-size:18px}
.hf-story-dialog-body p{margin:0;font-size:13.5px;line-height:1.55;color:var(--hf-color-text-2)}
.hf-story-dialog-body .btn{align-self:flex-start;margin-top:6px}
@media(max-width:900px){.hf-story-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hero-3d-cube{display:none}.hero-scroll{display:none}}
.hf-brand-hero{position:relative;isolation:isolate;overflow:hidden;color:#fff;padding:100px 0 90px;background:#07251b}
.hf-brand-hero-bg{position:absolute;inset:0;z-index:-3;background-size:cover;background-position:center;filter:saturate(1.05);transform:scale(1.02);animation:hfHeroDrift 26s ease-in-out infinite alternate}
.hf-brand-hero-shade{position:absolute;inset:0;z-index:-2;background:radial-gradient(110% 110% at 15% 25%,rgba(2,20,14,.94),rgba(3,25,18,.68) 45%,rgba(4,32,23,.28) 100%)}
.hf-brand-hero:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(50% 50% at 82% 24%,rgba(0,185,107,.2),transparent 70%)}
.hf-brand-hero>.container{position:relative;z-index:1}
.hf-brand-hero .eyebrow{color:#9cf7cd;display:inline-flex;padding:6px 13px;border-radius:999px;background:rgba(0,185,107,.18);border:1px solid rgba(126,240,184,.4);margin-bottom:18px}
.hf-brand-hero-head{display:flex;gap:28px;align-items:center;flex-wrap:wrap}
.hf-brand-hero-logo{display:flex;align-items:center;justify-content:center;width:132px;height:132px;padding:18px;border-radius:24px;background:rgba(255,255,255,.94);box-shadow:0 20px 60px rgba(0,0,0,.3);flex:none}
.hf-brand-hero-logo img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.hf-brand-hero-wordmark{font-size:34px;font-weight:900;letter-spacing:-.02em;color:#07251b}
.hf-brand-hero h1{font-size:clamp(34px,4.4vw,56px);line-height:1.06;letter-spacing:-.03em;margin:0 0 10px;color:#fff}
.hf-brand-badge{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:linear-gradient(135deg,rgba(0,201,122,.92),rgba(0,148,90,.92));color:#fff;font-size:12.5px;font-weight:700;letter-spacing:.01em;box-shadow:0 8px 24px rgba(0,185,107,.35)}
.hf-brand-hero .lead{font-size:clamp(16px,1.4vw,19px);line-height:1.6;color:rgba(255,255,255,.88);max-width:680px;margin:16px 0 0}
.hf-brand-hero .hero-actions{margin-top:26px;gap:12px}
.hf-brand-hero .hero-actions .btn{padding:12px 24px;font-size:14.5px}
.hf-brand-hero .hero-actions .btn:not(.btn-outline){background:linear-gradient(135deg,#00c97a,#00945a);border-color:transparent;box-shadow:0 14px 36px rgba(0,185,107,.4)}
.hf-brand-hero .hero-actions .btn-outline{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.5);color:#fff!important;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.hf-brand-facts-section{padding-top:0;margin-top:-46px;position:relative;z-index:2}
.hf-brand-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
.hf-brand-fact{display:flex;flex-direction:column;gap:4px;padding:20px 22px;border:1px solid var(--hf-color-border);border-radius:18px;background:var(--hf-color-surface);box-shadow:0 18px 44px rgba(8,45,30,.1)}
.hf-brand-fact strong{font-size:26px;line-height:1.1;font-weight:900;letter-spacing:-.02em;color:var(--hf-color-brand-strong);overflow-wrap:anywhere}
.hf-brand-fact span{font-size:12.5px;color:var(--hf-color-text-2)}
.hf-brand-cats{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}
.hf-brand-cat{padding:7px 14px;border-radius:999px;border:1px solid var(--hf-color-border);background:var(--hf-color-surface-2);font-size:12.5px;font-weight:600;color:var(--hf-color-text-2)}
.hf-brand-story{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:36px;align-items:start;margin:44px 0 6px}
.hf-brand-story h2{font-size:clamp(26px,3vw,36px);line-height:1.15;letter-spacing:-.02em;margin:0 0 14px}
.hf-brand-story p{color:var(--hf-color-text-2);font-size:15px;line-height:1.7;margin:0 0 12px}
.hf-brand-highlights{margin:0;padding:24px;border:1px solid var(--hf-color-border);border-radius:20px;background:linear-gradient(160deg,var(--hf-color-surface),var(--hf-color-surface-2))}
.hf-brand-highlights h3{margin:0 0 12px;font-size:17px}
.hf-brand-highlights ul{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.hf-brand-highlights li{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.5;color:var(--hf-color-text-2)}
.hf-brand-highlights li:before{content:"✓";flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:2px;border-radius:50%;background:rgba(0,185,107,.14);border:1px solid rgba(0,185,107,.32);color:var(--hf-color-brand-strong);font-size:11px;font-weight:800}
.hf-brand-products{margin-top:40px}
.hf-brand-products .section-head{margin-bottom:22px}
.hf-product-crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 18px;font-size:13px;color:var(--hf-color-text-2)}
.hf-product-crumbs a{color:var(--hf-color-brand-strong);font-weight:600;text-decoration:none}
.hf-product-crumbs a:hover{text-decoration:underline}
.hf-product-detail-section{padding-top:56px}
.hf-product-detail{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:44px;align-items:start}
.hf-product-gallery{position:sticky;top:96px}
.hf-product-stage{position:relative;border:1px solid var(--hf-color-border);border-radius:24px;overflow:hidden;background:radial-gradient(120% 120% at 50% 0%,var(--hf-color-surface) 0%,var(--hf-color-surface-2) 100%);box-shadow:0 26px 70px rgba(8,45,30,.12);aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;padding:22px}
.hf-product-main-image{width:100%;height:100%;object-fit:contain;transition:transform .8s cubic-bezier(.22,.61,.36,1);display:block;border:0;border-radius:0;background:transparent;padding:0;max-height:none}
.hf-product-stage:hover .hf-product-main-image{transform:scale(1.04)}
.hf-product-thumbs{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
.hf-product-thumb{width:76px;height:64px;padding:4px;border:1.5px solid var(--hf-color-border);border-radius:14px;background:var(--hf-color-surface);overflow:hidden;cursor:pointer;transition:border-color .2s ease,box-shadow .2s ease,transform .2s ease}
.hf-product-thumb.is-active,.hf-product-thumb:hover{border-color:var(--hf-color-brand);box-shadow:0 8px 22px rgba(0,185,107,.2);transform:translateY(-2px)}
.hf-product-thumb img{width:100%;height:100%;object-fit:contain;display:block}
.hf-product-info{min-width:0}
.hf-product-brand-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.hf-product-brand{display:inline-flex;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:999px;border:1px solid var(--hf-color-border);background:var(--hf-color-surface);font-size:12.5px;font-weight:700;color:var(--hf-color-text);text-decoration:none;transition:border-color .2s ease,box-shadow .2s ease}
.hf-product-brand:hover{border-color:var(--hf-color-brand);box-shadow:0 6px 18px rgba(0,185,107,.15)}
.hf-product-brand img{height:18px;width:auto;max-width:64px;object-fit:contain}
.hf-product-category{display:inline-flex;padding:6px 12px;border-radius:999px;background:rgba(0,185,107,.1);border:1px solid rgba(0,185,107,.22);font-size:12px;font-weight:700;color:var(--hf-color-brand-strong);text-decoration:none}
.hf-product-stock{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:999px;font-size:12px;font-weight:700}
.hf-product-stock:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.hf-product-stock--in{background:rgba(0,185,107,.12);border:1px solid rgba(0,185,107,.3);color:#007a46}
.hf-product-stock--out{background:rgba(232,89,12,.1);border:1px solid rgba(232,89,12,.3);color:#c2410c}
.hf-product-info h1{margin:0 0 8px;font-size:clamp(28px,3.2vw,42px);line-height:1.08;letter-spacing:-.025em}
.hf-product-model{margin:0 0 18px;color:var(--hf-color-text-2);font-size:14px}
.hf-spec-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 22px}
.hf-spec-item{display:flex;flex-direction:column;gap:3px;padding:12px 14px;border:1px solid var(--hf-color-border);border-radius:14px;background:var(--hf-color-surface-2);min-width:0}
.hf-spec-item dt{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--hf-color-text-3);margin:0}
.hf-spec-item dd{margin:0;font-size:14px;font-weight:600;color:var(--hf-color-text);word-break:break-word}
.hf-product-actions{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 16px}
.hf-product-actions .btn{padding:13px 24px;font-size:14.5px;transition:transform .25s ease,box-shadow .25s ease}
.hf-product-actions .btn:not(.btn-outline){background:linear-gradient(135deg,#00c97a,#00945a);border-color:transparent;box-shadow:0 14px 36px rgba(0,185,107,.34)}
.hf-product-actions .btn:hover{transform:translateY(-2px)}
.hf-product-resources{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 20px}
.hf-product-resources .btn{padding:9px 16px;border-radius:12px;font-size:13px}
.hf-product-trust{list-style:none;margin:0 0 22px;padding:16px 18px;display:grid;gap:8px;border:1px solid var(--hf-color-border);border-radius:16px;background:linear-gradient(160deg,var(--hf-color-surface),var(--hf-color-surface-2))}
.hf-product-trust li{display:flex;gap:9px;align-items:flex-start;font-size:13px;line-height:1.45;color:var(--hf-color-text-2)}
.hf-product-trust li:before{content:"✓";flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:1px;border-radius:50%;background:rgba(0,185,107,.14);border:1px solid rgba(0,185,107,.32);color:var(--hf-color-brand-strong);font-size:11px;font-weight:800}
.hf-product-description{margin:0 0 16px;padding-top:18px;border-top:1px solid var(--hf-color-border);color:var(--hf-color-text-2);font-size:14.5px;line-height:1.7}
.hf-product-highlights{list-style:none;margin:0 0 18px;padding:0;display:grid;gap:8px;color:var(--hf-color-text-2);font-size:14px;line-height:1.55}
.hf-product-highlights li{display:flex;gap:9px;align-items:flex-start}
.hf-product-highlights li:before{content:"✓";flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:2px;border-radius:50%;background:rgba(0,185,107,.14);border:1px solid rgba(0,185,107,.32);color:var(--hf-color-brand-strong);font-size:11px;font-weight:800}
.hf-product-back{margin:18px 0 0;font-size:13px}
.hf-product-back a{color:var(--hf-color-brand-strong);text-decoration:none;font-weight:600}
#pdp-overview,#pdp-features,#pdp-specs,#brand-overview,#brand-scenes,#brand-products{scroll-margin-top:132px}
.hf-pdp-nav{position:sticky;top:69px;z-index:40;background:rgba(255,255,255,.9);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);border-bottom:1px solid var(--hf-color-border)}
.hf-pdp-nav-inner{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:54px}
.hf-pdp-nav-links{display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none}
.hf-pdp-nav-links::-webkit-scrollbar{display:none}
.hf-pdp-nav-links a{white-space:nowrap;padding:8px 14px;border-radius:999px;font-size:13.5px;font-weight:600;color:var(--hf-color-text-2);text-decoration:none;transition:background .2s ease,color .2s ease}
.hf-pdp-nav-links a:hover,.hf-pdp-nav-links a.is-active{background:rgba(0,185,107,.1);color:var(--hf-color-brand-strong)}
.hf-pdp-nav-actions{flex:none}
.hf-pdp-hero{padding:34px 0 56px;background:linear-gradient(180deg,var(--hf-color-surface-2) 0%,var(--hf-color-bg) 78%)}
.hf-pdp-tags{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.hf-pdp-tags span{padding:5px 11px;border-radius:8px;background:var(--hf-color-surface-2);border:1px solid var(--hf-color-border);font-size:11.5px;font-weight:600;color:var(--hf-color-text-2)}
.hf-pdp-section{padding:72px 0;border-top:1px solid var(--hf-color-border)}
.hf-pdp-features{background:var(--hf-color-surface)}
.hf-pdp-specs{background:var(--hf-color-surface-2)}
.hf-pdp-section-head{max-width:760px;margin-bottom:30px}
.hf-pdp-section-head .eyebrow{margin:0 0 10px;color:var(--hf-color-brand-strong)}
.hf-pdp-section-head h2{margin:0;font-size:clamp(26px,3vw,38px);line-height:1.12;letter-spacing:-.025em}
.hf-pdp-features-grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:36px;align-items:start}
.hf-pdp-features-grid--single{grid-template-columns:1fr}
.hf-pdp-prose .hf-product-description{margin:0;padding-top:0;border-top:0;font-size:15.5px;line-height:1.75}
.hf-pdp-highlights{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.hf-pdp-highlights li{display:flex;gap:14px;align-items:flex-start;padding:16px 18px;border:1px solid var(--hf-color-border);border-radius:16px;background:var(--hf-color-surface);font-size:14.5px;line-height:1.5;color:var(--hf-color-text);box-shadow:0 8px 24px rgba(8,45,30,.05)}
.hf-pdp-highlights li:before{display:none}
.hf-pdp-step{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:34px;border-radius:10px;background:rgba(0,185,107,.12);border:1px solid rgba(0,185,107,.28);color:var(--hf-color-brand-strong);font-size:12px;font-weight:800;letter-spacing:.02em}
.hf-spec-grid--full{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0}
.hf-spec-grid--full .hf-spec-item{padding:18px 20px;border-radius:16px;background:var(--hf-color-surface);box-shadow:0 8px 24px rgba(8,45,30,.05)}
.hf-spec-grid--full dt{font-size:11.5px}
.hf-spec-grid--full dd{font-size:15px}
.hf-brand-subnav{position:sticky;top:69px;z-index:40;background:rgba(255,255,255,.9);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);border-top:1px solid var(--hf-color-border);border-bottom:1px solid var(--hf-color-border)}
.hf-brand-subnav-inner{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:54px}
.hf-brand-subnav-links{display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none}
.hf-brand-subnav-links::-webkit-scrollbar{display:none}
.hf-brand-subnav-links a{white-space:nowrap;padding:8px 14px;border-radius:999px;font-size:13.5px;font-weight:600;color:var(--hf-color-text-2);text-decoration:none;transition:background .2s ease,color .2s ease}
.hf-brand-subnav-links a:hover{background:rgba(0,185,107,.1);color:var(--hf-color-brand-strong)}
.hf-brand-scenes-section{padding:72px 0;background:var(--hf-color-surface-2);border-top:1px solid var(--hf-color-border);border-bottom:1px solid var(--hf-color-border)}
.hf-brand-scenes{display:grid;grid-template-columns:repeat(var(--hf-scene-cols,3),minmax(0,1fr));gap:20px}
.hf-brand-scene{position:relative;display:flex;flex-direction:column;border:1px solid var(--hf-color-border);border-radius:22px;overflow:hidden;background:var(--hf-color-surface);box-shadow:0 18px 44px rgba(8,45,30,.08);transition:transform .35s cubic-bezier(.22,.61,.36,1),box-shadow .35s ease}
.hf-brand-scene:hover{transform:translateY(-6px);box-shadow:0 28px 64px rgba(8,45,30,.14)}
.hf-brand-scene-media{aspect-ratio:4/3;overflow:hidden;background:var(--hf-color-surface-2)}
.hf-brand-scene-media img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .8s cubic-bezier(.22,.61,.36,1)}
.hf-brand-scene:hover .hf-brand-scene-media img{transform:scale(1.06)}
.hf-brand-scene-body{display:flex;flex-direction:column;gap:8px;padding:22px 24px 24px;flex:1}
.hf-brand-scene-body h3{margin:0;font-size:19px;line-height:1.25;letter-spacing:-.01em}
.hf-brand-scene-body p{margin:0;font-size:13.5px;line-height:1.6;color:var(--hf-color-text-2)}
.hf-brand-scene-link{margin-top:auto;padding-top:6px;font-size:13px;font-weight:700;color:var(--hf-color-brand-strong);text-decoration:none}
.hf-brand-scene-link:hover{text-decoration:underline}
.hf-brand-products-section{padding-top:72px}
@media(max-width:900px){.hf-pdp-hero{padding:24px 0 40px}.hf-pdp-section,.hf-brand-scenes-section{padding:52px 0}.hf-pdp-features-grid{grid-template-columns:1fr;gap:24px}.hf-spec-grid--full{grid-template-columns:repeat(2,minmax(0,1fr))}.hf-brand-scenes{grid-template-columns:1fr}.hf-pdp-nav,.hf-brand-subnav{top:61px}#pdp-overview,#pdp-features,#pdp-specs,#brand-overview,#brand-scenes,#brand-products{scroll-margin-top:118px}}
@media(max-width:640px){.hf-spec-grid--full{grid-template-columns:1fr}.hf-pdp-nav-inner,.hf-brand-subnav-inner{min-height:48px}.hf-pdp-nav-links a,.hf-brand-subnav-links a{padding:7px 10px;font-size:12.5px}.hf-pdp-nav-actions .btn,.hf-brand-subnav-inner>.btn{padding:6px 12px;font-size:12.5px}}@media(max-width:900px){.hf-brand-hero{padding:72px 0 70px}.hf-brand-hero-head{gap:18px}.hf-brand-hero-logo{width:96px;height:96px;border-radius:18px}.hf-brand-story{grid-template-columns:1fr}.hf-brand-facts-section{margin-top:-30px}.hf-product-detail{grid-template-columns:1fr;gap:28px}.hf-product-gallery{position:static}}
@media(max-width:640px){.hf-brand-facts{grid-template-columns:repeat(2,minmax(0,1fr))}.hf-brand-fact{padding:16px}.hf-brand-fact strong{font-size:22px}.hf-spec-grid{grid-template-columns:1fr}.hf-product-actions .btn{flex:1;justify-content:center}}
@media(max-width:900px){.hf-product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hf-product-categories{grid-template-columns:repeat(2,minmax(0,1fr))}.hf-brand-wall{grid-template-columns:1fr}.hf-product-detail{grid-template-columns:1fr}.hf-hero-brands{grid-template-columns:1fr}}
@media(max-width:640px){.hf-product-grid{grid-template-columns:1fr}.hf-product-categories{grid-template-columns:1fr}.hf-story-grid{grid-template-columns:1fr}.site-brand-logo{height:32px;max-width:150px}.hf-lead-form .form-grid{grid-template-columns:1fr}.hf-cookie-banner{left:10px;right:10px;bottom:10px}.hf-whatsapp{right:12px;bottom:12px}}
@media(prefers-reduced-motion:reduce){.hero-3d,.hero-3d *,.hero-scroll i,.hero-video{animation:none!important}.hero-3d-parallax{transform:none!important}.hero-video{transition:none}.hf-motion [data-hf-reveal]{opacity:1!important;transform:none!important}}`;
