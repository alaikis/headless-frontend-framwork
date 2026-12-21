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
.site-brand{display:inline-flex;align-items:center;gap:9px;flex:0 0 auto}
.site-brand-mark{width:32px;height:32px;flex:0 0 32px;display:block;border-radius:9px;box-shadow:0 4px 12px rgba(17,109,255,.22)}
.site-brand-name{line-height:1.1}
.site-brand-mark--footer{width:24px;height:24px;flex-basis:24px;border-radius:7px;box-shadow:none}
.hf-footer-brand-row{display:inline-flex;align-items:center;gap:8px}
.hf-route-progress{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .15s ease;overflow:hidden}
.hf-route-progress::before{content:"";display:block;height:100%;width:38%;border-radius:0 999px 999px 0;background:linear-gradient(90deg,var(--hf-color-brand),#39b8ff 55%,var(--hf-color-accent));box-shadow:0 0 12px color-mix(in srgb,var(--hf-color-brand) 60%,transparent);transform:translateX(-130%)}
body.hf-navigating .hf-route-progress,body.hf-translating .hf-route-progress{opacity:1}
body.hf-navigating .hf-route-progress::before,body.hf-translating .hf-route-progress::before{animation:hf-route-loading 1.05s cubic-bezier(.45,.05,.55,.95) infinite}
@keyframes hf-route-loading{0%{transform:translateX(-130%)}100%{transform:translateX(390%)}}
@media(prefers-reduced-motion:reduce){.hf-route-progress::before{animation:none!important;transform:none;width:100%;opacity:.8}}
@media(max-width:760px){.hf-desktop-nav,.hf-header-actions{display:none}.hf-mobile-details{display:block;width:100%}.hf-header-inner{justify-content:space-between}.hf-hero-inner,.hf-media-hero-inner,.hf-media-text{grid-template-columns:1fr}.hf-media-text.hf-reverse .hf-media-text-body{order:0}.hf-grid,.hf-gallery{grid-template-columns:1fr 1fr}}
@media(max-width:480px){.hf-grid,.hf-gallery{grid-template-columns:1fr}.hf-nav{gap:12px}.hf-hero{padding:26px 0}}
`;
