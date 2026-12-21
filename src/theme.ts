const DEFAULT_TOKENS: Record<string, string> = {
  '--hf-color-bg': '#ffffff',
  '--hf-color-surface': '#f7f8f7',
  '--hf-color-text': '#161d19',
  '--hf-color-muted': '#5c6861',
  '--hf-color-brand': '#00b96b',
  '--hf-color-brand-contrast': '#ffffff',
  '--hf-color-border': '#dfe5e1',
  '--hf-radius': '12px',
  '--hf-font': 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  '--hf-max-width': '1120px'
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
  const vars = Object.entries(merged)
    .map(([key, value]) => `${key}:${value}`)
    .join(';');
  let custom = '';
  if (typeof customCss === 'string' && customCss.trim()) {
    custom = customCss
      .replace(/<\/?script[^>]*>/gi, '')
      .replace(/expression\s*\(|javascript:/gi, '')
      .slice(0, 20000);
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
.hf-nav{display:flex;gap:18px;align-items:center;flex-wrap:wrap}
.hf-nav a{color:var(--hf-color-text);font-size:14px;font-weight:600}
.hf-nav a[aria-current="page"]{color:var(--hf-color-brand)}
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
.hf-footer-columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:20px;margin-bottom:18px}
.hf-footer-columns h3{font-size:13px;color:var(--hf-color-text);margin:0 0 8px}
.hf-footer-columns a{display:block;color:var(--hf-color-muted);margin-bottom:4px}
.hf-footer-bottom{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;border-top:1px solid var(--hf-color-border);padding-top:14px}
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
@media(max-width:760px){.hf-hero-inner,.hf-media-text{grid-template-columns:1fr}.hf-media-text.hf-reverse .hf-media-text-body{order:0}.hf-grid,.hf-gallery{grid-template-columns:1fr 1fr}}
@media(max-width:480px){.hf-grid,.hf-gallery{grid-template-columns:1fr}.hf-nav{gap:12px}.hf-hero{padding:26px 0}}
`;
