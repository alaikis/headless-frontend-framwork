import type { AsoConfig, Block, SitePayload } from './types';
import { escapeHtml, escapeAttr, safeHref, safeImageUrl } from './security';
import { localizeHref } from './i18n';

export interface RenderContext {
  site: SitePayload;
  locale: string;
  defaultLocale: string;
  supportedLocales: string[];
  localize: (href: string) => string;
  path?: string;
}

interface RenderedBlock {
  html: string;
  faq?: { question: string; answer: string }[];
}

function str(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function safeVariant(value: unknown): string {
  const variant = str(value).trim().toLowerCase();
  return /^[a-z0-9-]{1,24}$/.test(variant) ? variant : '';
}

function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => str(item).trim()).filter(Boolean);
  const text = str(value);
  if (!text.trim()) return [];
  return text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
}

function cssUrl(url: string): string {
  return url.replace(/['"()<>\\\s]/g, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`);
}

function bgStyle(url: string): string {
  return url ? ` style="background-image:url('${cssUrl(url)}')"` : '';
}

function schemaEntry(ctx: RenderContext, blockType: string) {
  const schema = ctx.site.blockSchema;
  const entry = schema && typeof schema === 'object' ? schema[blockType] : undefined;
  return entry && typeof entry === 'object' ? entry : null;
}

function schemaClass(ctx: RenderContext, blockType: string, kind: 'sectionStyles' | 'layoutClasses', key: string, fallback: string): string {
  const entry = schemaEntry(ctx, blockType);
  const map = entry ? entry[kind] : undefined;
  if (map && typeof map === 'object') {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      const value = map[key];
      if (typeof value === 'string') return value;
    }
    if (Object.prototype.hasOwnProperty.call(map, 'default')) {
      const value = map.default;
      if (typeof value === 'string') return value;
    }
  }
  return fallback;
}

function resolveVariant(
  ctx: RenderContext,
  blockType: string,
  variant: string,
  fallbackClass: string,
  fallbackLayout: string
): { className: string; layout: string } {
  const entry = schemaEntry(ctx, blockType);
  const variants = entry?.variants;
  if (variants && typeof variants === 'object') {
    const key = variant && Object.prototype.hasOwnProperty.call(variants, variant)
      ? variant
      : Object.prototype.hasOwnProperty.call(variants, 'default')
        ? 'default'
        : '';
    if (key) {
      const raw = variants[key];
      if (typeof raw === 'string') return { className: raw, layout: fallbackLayout };
      if (raw && typeof raw === 'object') {
        const className = typeof raw.class === 'string' ? raw.class : fallbackClass;
        const layout = typeof raw.layout === 'string' && /^[a-z0-9-]{1,24}$/i.test(raw.layout) ? raw.layout : fallbackLayout;
        return { className, layout };
      }
    }
  }
  return { className: fallbackClass, layout: fallbackLayout };
}

function sectionWrap(ctx: RenderContext, blockType: string, surface: unknown, inner: string, attrs = ''): string {
  const style = safeVariant(surface) || 'standard';
  const defaultClass = style === 'glass'
    ? 'site-section glass-section'
    : style === 'muted' || style === 'tight'
      ? 'site-section site-section--tight'
      : style === 'default'
        ? 'site-section'
        : 'site-section';
  const resolved = schemaClass(ctx, blockType, 'sectionStyles', style, defaultClass);
  const className = resolved || defaultClass;
  const background = style === 'muted' || style === 'tight' ? ' style="background:var(--surface-2)"' : '';
  return `<section class="${escapeAttr(className)}"${attrs}${background} data-hf-reveal><div class="container">${inner}</div></section>`;
}

function sectionHead(props: Record<string, unknown>): string {
  const eyebrow = str(props.eyebrow).trim();
  const title = str(props.title).trim();
  const subtitle = str(props.subtitle ?? props.lead).trim();
  if (!eyebrow && !title && !subtitle) return '';
  return `<div class="section-head">${eyebrow ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}</div>`;
}

function isOutlineVariant(variant: unknown): boolean {
  const kind = safeVariant(variant);
  return kind === 'secondary' || kind === 'outline' || kind === 'tertiary';
}

function linkHtml(label: unknown, href: unknown, ctx: RenderContext, variant?: string, size = '', inlineStyle = ''): string {
  const text = str(label).trim();
  const url = safeHref(str(href));
  if (!text || !url) return '';
  const cls = ['btn', size === 'sm' ? 'btn-sm' : '', isOutlineVariant(variant) ? 'btn-outline' : ''].filter(Boolean).join(' ');
  const style = inlineStyle ? ` style="${inlineStyle}"` : '';
  return `<a class="${cls}"${style} href="${escapeHtml(ctx.localize(url))}">${escapeHtml(text)}</a>`;
}

function actionsHtml(actions: unknown, ctx: RenderContext, className = 'cta-row', size = '', immersive = false): string {
  const items = arr(actions)
    .map((item) => {
      const action = record(item);
      const variant = str(action.variant) || str(action.style);
      const outline = isOutlineVariant(variant);
      const inlineStyle = immersive && outline ? 'color:#fff!important;border-color:rgba(255,255,255,.6)' : '';
      return linkHtml(action.label, action.href, ctx, variant, size, inlineStyle);
    })
    .filter(Boolean);
  return items.length ? `<div class="${className}">${items.join('')}</div>` : '';
}

function cardBulletsHtml(card: Record<string, unknown>): string {
  const bullets = textList(card.bullets);
  if (!bullets.length) return '';
  return `<ul>${bullets.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

function cardLinksHtml(card: Record<string, unknown>, ctx: RenderContext): string {
  const links = arr(card.links)
    .map((item) => {
      const link = record(item);
      return linkHtml(link.label, link.href, ctx, str(link.variant) || 'outline', 'sm');
    })
    .filter(Boolean);
  return links.length ? `<div class="cta-row">${links.join('')}</div>` : '';
}

function nextLinkHtml(card: Record<string, unknown>, ctx: RenderContext): string {
  const href = safeHref(str(card.href));
  if (!href) return '';
  const cta = str(card.cta).trim() || 'Learn more';
  return `<a class="next" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(cta)} →</a>`;
}

function galleryHtml(gallery: unknown, ctx: RenderContext, marginTop = 0): string {
  const items = arr(gallery)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image ?? p.src));
      if (!image) return '';
      return `<figure style="margin:0"><img src="${escapeHtml(image)}" alt="${escapeHtml(str(p.alt) || str(p.caption))}" loading="lazy" decoding="async">${p.caption ? `<figcaption class="muted">${escapeHtml(str(p.caption))}</figcaption>` : ''}</figure>`;
    })
    .filter(Boolean);
  if (!items.length) return '';
  return `<div class="gallery-strip"${marginTop ? ` style="margin-top:${marginTop}px"` : ''}>${items.join('')}</div>`;
}

function renderHero(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const title = str(props.title);
  const eyebrow = str(props.eyebrow).trim();
  const subtitle = str(props.subtitle).trim();
  const actions = actionsHtml(props.actions, ctx, 'hero-actions');
  return {
    html: `<section class="hero-b2b"><div class="container">${eyebrow ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}<h1>${escapeHtml(title)}</h1>${subtitle ? `<p class="lead">${escapeHtml(subtitle)}</p>` : ''}${actions}</div></section>`
  };
}

function renderRichText(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const body = props.body;
  const paragraphs: string[] = [];
  if (typeof body === 'string') {
    for (const line of body.split(/\n{2,}/)) {
      const trimmed = line.trim();
      if (trimmed) paragraphs.push(`<p>${escapeHtml(trimmed).replace(/\n/g, '<br>')}</p>`);
    }
  } else {
    for (const item of arr(body)) {
      if (typeof item === 'string' && item.trim()) paragraphs.push(`<p>${escapeHtml(item.trim())}</p>`);
    }
  }
  const title = str(props.title).trim();
  return {
    html: sectionWrap(ctx, 'rich_text', 'standard', `<div class="policy-content">${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${paragraphs.join('')}</div>`)
  };
}

function renderFeatures(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image));
      const title = str(p.title);
      if (!title && !str(p.text)) return '';
      return `<article class="info-card">${image ? `<img class="card-media" src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async">` : ''}<h3>${escapeHtml(title)}</h3>${p.text ? `<p>${escapeHtml(str(p.text))}</p>` : ''}</article>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  const gridClass = schemaClass(ctx, 'features', 'layoutClasses', String(columns), columns === 4 ? 'grid grid-4' : columns === 3 ? 'grid grid-3' : 'grid');
  return {
    html: sectionWrap(ctx, 'features', props.sectionStyle ?? 'standard', `${sectionHead(props)}<div class="${escapeAttr(gridClass)}" style="--cols:${columns}">${items.join('')}</div>`)
  };
}

function renderCta(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const actions = actionsHtml(props.actions, ctx, 'hero-actions');
  return {
    html: sectionWrap(ctx, 'cta', 'standard', `<div class="media-band"><h2>${escapeHtml(str(props.title))}</h2>${props.text ? `<p>${escapeHtml(str(props.text))}</p>` : ''}${actions}</div>`)
  };
}

function renderFaq(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const faq: { question: string; answer: string }[] = [];
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const question = str(p.question).trim();
      const answer = str(p.answer).trim();
      if (!question || !answer) return '';
      faq.push({ question, answer });
      return `<details class="info-card" style="margin-bottom:12px"><summary><strong>${escapeHtml(question)}</strong></summary><p>${escapeHtml(answer)}</p></details>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '', faq };
  const surface = props.surface ?? props.sectionStyle ?? 'standard';
  return {
    html: sectionWrap(ctx, 'faq', surface, `${sectionHead(props)}${items.join('')}`, ' data-hf-block="faq"'),
    faq
  };
}

function renderGallery(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image ?? p.src));
      if (!image) return '';
      const href = safeHref(str(p.href));
      const img = `<img src="${escapeHtml(image)}" alt="${escapeHtml(str(p.alt) || str(p.caption))}" loading="lazy" decoding="async">`;
      const inner = href ? `<a href="${escapeHtml(ctx.localize(href))}">${img}</a>` : img;
      return `<figure style="margin:0">${inner}${p.caption ? `<figcaption class="muted">${escapeHtml(str(p.caption))}</figcaption>` : ''}</figure>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  return {
    html: sectionWrap(ctx, 'gallery', 'standard', `${sectionHead(props)}<div class="gallery-strip">${items.join('')}</div>`)
  };
}

function renderMediaText(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const image = safeImageUrl(str(props.image));
  const title = str(props.title).trim();
  const eyebrow = str(props.eyebrow).trim();
  const mediaPosition = str(props.mediaPosition || props.imagePosition).trim().toLowerCase();
  const sectionStyle = props.sectionStyle ?? props.surface ?? 'standard';
  const headOutside = props.headOutside === true || props.headOutside === 'yes' || props.headOutside === 'true';
  const head = `${eyebrow ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${title ? `<h2>${escapeHtml(title)}</h2>` : ''}`;
  const paragraphs = textList(props.paragraphs ?? props.text)
    .map((item) => `<p style="color:var(--text-2)">${escapeHtml(item)}</p>`)
    .join('');
  const bullets = textList(props.bullets);
  const bulletsHtml = bullets.length ? `<ul class="feature-list">${bullets.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';
  const note = str(props.note).trim();
  const footnote = str(props.footnote).trim();
  const actions = actionsHtml(props.actions, ctx, 'cta-row');
  const body = `${headOutside ? '' : head}${paragraphs}${bulletsHtml}${note ? `<p>${escapeHtml(note)}</p>` : ''}${footnote ? `<p class="muted">${escapeHtml(footnote)}</p>` : ''}${actions}`;
  if (!body && !image) return { html: '' };
  const media = image ? `<div class="split-media"><img src="${escapeHtml(image)}" alt="${escapeHtml(str(props.imageAlt) || str(props.alt) || title)}" loading="lazy" decoding="async"></div>` : '';
  const text = `<div>${body}</div>`;
  const layoutKey = mediaPosition === 'right' ? 'right' : 'left';
  const splitClass = schemaClass(ctx, 'media_text', 'layoutClasses', layoutKey, mediaPosition === 'right' ? 'split reverse' : 'split');
  return {
    html: sectionWrap(ctx, 'media_text', sectionStyle, `${headOutside && head ? head : ''}<div class="${escapeAttr(splitClass)}">${media}${text}</div>`, ' data-hf-block="media-text"')
  };
}

function renderCards(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image));
      const href = safeHref(str(p.href));
      const title = str(p.title);
      const heading = title ? escapeHtml(title) : '';
      const links = href ? `<a class="btn btn-sm btn-outline" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(str(p.cta) || title || 'View')}</a>` : '';
      if (!title && !str(p.text) && !image) return '';
      return `<article class="card">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async">` : ''}<h3>${heading}</h3>${p.text ? `<p>${escapeHtml(str(p.text))}</p>` : ''}${links}</article>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  const gridClass = schemaClass(ctx, 'cards', 'layoutClasses', String(columns), columns === 4 ? 'grid grid-4' : columns === 3 ? 'grid grid-3' : 'grid');
  return {
    html: sectionWrap(ctx, 'cards', props.sectionStyle ?? 'standard', `${sectionHead(props)}<div class="${escapeAttr(gridClass)}" style="--cols:${columns}">${items.join('')}</div>`)
  };
}

function renderFormBlock(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const formKey = str(props.formKey).trim();
  if (!formKey || !/^[a-zA-Z0-9_-]{1,64}$/.test(formKey)) return { html: '' };
  const action = `/api/hff/forms/${formKey}`;
  const fields = arr(props.fields)
    .map((item) => {
      const field = record(item);
      const name = str(field.name).trim();
      if (!name || !/^[a-zA-Z0-9_-]{1,64}$/.test(name)) return '';
      const label = str(field.label) || name;
      const type = str(field.type) || 'text';
      const required = field.required ? ' required' : '';
      const placeholder = str(field.placeholder);
      const id = `hf-${formKey}-${name}`;
      let control = '';
      if (type === 'textarea') {
        control = `<textarea id="${escapeHtml(id)}" name="${escapeHtml(name)}" rows="${Math.min(Math.max(Number(field.rows) || 4, 2), 8)}"${required}${placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : ''}></textarea>`;
      } else if (type === 'select') {
        const options = arr(field.options).map((opt) => {
          const o = record(opt);
          const value = str(o.value ?? o.label ?? opt);
          return `<option value="${escapeHtml(value)}">${escapeHtml(str(o.label ?? value))}</option>`;
        }).join('');
        control = `<select id="${escapeHtml(id)}" name="${escapeHtml(name)}"${required}>${options}</select>`;
      } else if (type === 'hidden') {
        control = `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(str(field.value))}">`;
      } else {
        const inputType = ['text', 'email', 'tel', 'number', 'date', 'password', 'url'].includes(type) ? type : 'text';
        control = `<input id="${escapeHtml(id)}" type="${inputType}" name="${escapeHtml(name)}"${required}${placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : ''}>`;
      }
      if (type === 'hidden') return control;
      return `<label class="hf-field" for="${escapeHtml(id)}"><span>${escapeHtml(label)}${field.required ? ' *' : ''}</span>${control}</label>`;
    })
    .filter(Boolean);
  if (fields.length === 0) return { html: '' };
  const hidden = Object.entries(record(props.hiddenFields))
    .map(([key, value]) => `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(str(value))}">`)
    .join('');
  return {
    html: sectionWrap(ctx, 'form', props.sectionStyle ?? 'standard', `${sectionHead(props)}${props.text ? `<p class="muted">${escapeHtml(str(props.text))}</p>` : ''}<form class="hf-form form-grid" method="post" action="${escapeHtml(action)}">${hidden}${fields.join('')}<button class="btn" type="submit">${escapeHtml(str(props.submitLabel) || 'Submit')}</button></form>`)
  };
}

function renderMediaHero(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const image = safeImageUrl(str(props.image));
  const video = safeImageUrl(str(props.video));
  const title = str(props.title).trim();
  const eyebrow = str(props.eyebrow).trim();
  const kicker = str(props.kicker).trim();
  const subtitle = str(props.subtitle || props.lead).trim();
  const variant = safeVariant(props.variant);
  const stats = textList(props.stats);
  const compact = props.compact === true || props.compact === 'yes' || props.compact === 'true';
  const fadeBottom = props.fadeBottom === true || props.fadeBottom === 'yes' || props.fadeBottom === 'true';
  const fullHeight = props.fullHeight === true || props.fullHeight === 'yes' || props.fullHeight === 'true';
  const animation = safeVariant(props.animation) || 'full';
  const scrollLabel = str(props.scrollLabel).trim();
  const heroBrands = arr(props.brands)
    .map((item) => {
      const row = record(item);
      const name = str(row.name ?? row.title).trim();
      if (!name) return '';
      const role = str(row.role ?? row.identity).trim();
      const href = safeHref(str(row.href));
      return `<${href ? `a href="${escapeHtml(ctx.localize(href))}"` : 'div'} class="hf-hero-brand">${row.logo ? `<img src="${escapeHtml(safeImageUrl(str(row.logo)))}" alt="${escapeAttr(name)}" loading="lazy">` : ''}<strong>${escapeHtml(name)}</strong>${role ? `<span>${escapeHtml(role)}</span>` : ''}</${href ? 'a' : 'div'}>`;
    })
    .filter(Boolean)
    .join('');
  const heroBrandsHtml = heroBrands ? `<div class="hf-hero-brands" aria-label="Brand partners">${heroBrands}</div>` : '';
  const actions = actionsHtml(props.actions, ctx, 'hero-actions');
  const kickerHtml = kicker ? `<span class="hero-kicker">${escapeHtml(kicker)}</span>` : '';
  const statsHtml = stats.length ? `<div class="hero-stats">${stats.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>` : '';
  const videoHtml = video
    ? `<video class="hero-video" autoplay muted loop playsinline preload="auto" aria-hidden="true"${image ? ` poster="${escapeAttr(image)}"` : ''}><source src="${escapeHtml(video)}" type="video/mp4"></video>`
    : '';
  const immersiveDefault = variant === 'immersive' || fadeBottom;
  const resolved = resolveVariant(
    ctx,
    'media_hero',
    variant,
    immersiveDefault ? 'hero-immersive' : 'media-hero',
    immersiveDefault ? 'immersive' : 'standard'
  );
  const layout = resolved.layout;
  if (layout === 'immersive') {
    const background = image
      ? `<div class="hero-bg"${bgStyle(image)} role="img" aria-label="${escapeAttr(title)}"></div>`
      : '<div class="hero-bg"></div>';
    const decoration = '<div class="hero-3d" aria-hidden="true"><div class="hero-3d-parallax"><div class="hero-3d-grid"></div><div class="hero-3d-orb hero-3d-orb--a"></div><div class="hero-3d-orb hero-3d-orb--b"></div><div class="hero-3d-ring"></div><div class="hero-3d-cube"><span class="hero-3d-cube-face hero-3d-cube-face--front"></span><span class="hero-3d-cube-face hero-3d-cube-face--back"></span><span class="hero-3d-cube-face hero-3d-cube-face--right"></span><span class="hero-3d-cube-face hero-3d-cube-face--left"></span><span class="hero-3d-cube-face hero-3d-cube-face--top"></span><span class="hero-3d-cube-face hero-3d-cube-face--bottom"></span></div></div></div>';
    const scrollHtml = scrollLabel
      ? `<button type="button" class="hero-scroll" data-hero-scroll aria-label="${escapeAttr(scrollLabel)}"><span>${escapeHtml(scrollLabel)}</span><i aria-hidden="true"></i></button>`
      : '';
    return {
      html: `<section class="${escapeAttr(resolved.className || 'hero-immersive')}${fullHeight ? ' hf-hero-fullscreen' : ''}" data-hf-block="media-hero" data-hf-anim="${escapeAttr(animation)}">${videoHtml}${background}<div class="hero-overlay"></div>${decoration}<div class="container">${eyebrow && !kicker ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${kickerHtml}${title ? `<h1>${escapeHtml(title)}</h1>` : ''}${subtitle ? `<p class="lead">${escapeHtml(subtitle)}</p>` : ''}${actions}${statsHtml}${heroBrandsHtml}</div>${scrollHtml}</section>`
    };
  }
  const standardClass = [resolved.className || 'media-hero', compact ? 'compact' : ''].filter(Boolean).join(' ');
  return {
    html: `<section class="${escapeAttr(standardClass)}" data-hf-block="media-hero">${videoHtml}${image ? `<div class="media-bg"${bgStyle(image)} role="img" aria-label="${escapeAttr(title)}"></div>` : '<div class="media-bg"></div>'}<div class="media-overlay"></div><div class="container">${eyebrow ? `<p class="eyebrow" style="margin-top:16px">${escapeHtml(eyebrow)}</p>` : ''}${kickerHtml}${title ? `<h1>${escapeHtml(title)}</h1>` : ''}${subtitle ? `<p class="lead">${escapeHtml(subtitle)}</p>` : ''}${actions}${statsHtml}</div></section>`
  };
}

function defaultImageCardClass(variant: string): string {
  if (variant === 'coop') return 'coop-card glass-card';
  if (variant === 'resource') return 'resource-card glass-card';
  if (variant === 'info') return 'info-card';
  if (variant === 'glass') return 'solution-card glass-card';
  return 'image-card';
}

function renderImageCards(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const variant = safeVariant(props.variant) || 'image';
  const sectionStyle = props.sectionStyle ?? props.surface ?? 'standard';
  const source = arr(props.items).length ? arr(props.items) : arr(props.cards);
  const cards = source
    .map((item) => {
      const p = record(item);
      const cardVariant = safeVariant(p.variant) || variant;
      const resolvedCard = resolveVariant(ctx, 'image_cards', cardVariant, defaultImageCardClass(cardVariant), cardVariant);
      const cardLayout = resolvedCard.layout || cardVariant;
      const cardClass = resolvedCard.className;
      const image = safeImageUrl(str(p.image));
      const cardTitle = str(p.title).trim();
      const cardEyebrow = str(p.eyebrow).trim();
      const cardSubtitle = str(p.subtitle).trim();
      const text = str(p.text).trim();
      const note = str(p.note).trim();
      const bullets = cardBulletsHtml(p);
      const links = cardLinksHtml(p, ctx);
      const next = nextLinkHtml(p, ctx);
      if (!cardTitle && !text && !image) return '';
      const media = image
        ? `<img class="card-media" src="${escapeHtml(image)}" alt="${escapeHtml(cardTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
        : '';
      const eyebrowHtml = cardEyebrow ? `<p class="eyebrow">${escapeHtml(cardEyebrow)}</p>` : '';
      const titleHtml = cardTitle ? `<h3>${escapeHtml(cardTitle)}</h3>` : '';
      const subtitleHtml = cardSubtitle ? `<strong>${escapeHtml(cardSubtitle)}</strong>` : '';
      const textHtml = text ? `<p>${escapeHtml(text)}</p>` : '';
      const noteHtml = note ? `<div class="price-note">${escapeHtml(note)}</div>` : '';
      const cls = escapeAttr(cardClass || defaultImageCardClass(cardVariant));
      if (cardLayout === 'coop') {
        return `<article class="${cls}" data-hf-card="coop">${media}${cardEyebrow ? `<span class="role">${escapeHtml(cardEyebrow)}</span>` : ''}${titleHtml}${subtitleHtml}${textHtml}${noteHtml}${bullets}${links}${next}</article>`;
      }
      if (cardLayout === 'resource') {
        return `<article class="${cls}" data-hf-card="resource">${media}${str(p.badge) ? `<span class="badge">${escapeHtml(str(p.badge))}</span>` : ''}${eyebrowHtml}${titleHtml}${textHtml}${links}${!links && safeHref(str(p.href)) ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(ctx.localize(safeHref(str(p.href))))}">${escapeHtml(str(p.cta) || 'View resources')}</a>` : ''}</article>`;
      }
      if (cardLayout === 'info') {
        const infoLink = !links && safeHref(str(p.href))
          ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(ctx.localize(safeHref(str(p.href))))}">${escapeHtml(str(p.cta) || 'View')}</a>`
          : '';
        return `<article class="${cls}" data-hf-card="info">${media}<div class="info-card-body">${eyebrowHtml}${titleHtml}${subtitleHtml}${textHtml}${bullets}${noteHtml}${links}${infoLink}</div></article>`;
      }
      if (cardLayout === 'glass') {
        return `<article class="${cls}" data-hf-card="glass">${media}${eyebrowHtml}${titleHtml}${subtitleHtml}${textHtml}${noteHtml}${bullets}${links}${next}</article>`;
      }
      return `<article class="${cls}" data-hf-card="image">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(cardTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}<div class="image-card-body">${eyebrowHtml}${titleHtml}${subtitleHtml}${textHtml}${bullets}${noteHtml}${links}${!links ? next : ''}</div></article>`;
    })
    .filter(Boolean);
  if (cards.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  const gridFallback = columns === 4 ? 'grid grid-4' : columns === 3 ? 'grid grid-3' : 'grid';
  const gridClass = schemaClass(ctx, 'image_cards', 'layoutClasses', String(columns), gridFallback);
  const gallery = galleryHtml(props.gallery, ctx, 24);
  const buttons = actionsHtml(props.actions, ctx, 'cta-row', '');
  return {
    html: sectionWrap(ctx, 'image_cards', sectionStyle, `${sectionHead(props)}<div class="${escapeAttr(gridClass)}" style="--cols:${columns}">${cards.join('')}</div>${gallery}${buttons}`, ' data-hf-block="image-cards"')
  };
}

function renderChips(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const variant = safeVariant(props.variant) || 'capability';
  const surface = props.surface ?? props.sectionStyle ?? 'standard';
  const resolved = resolveVariant(
    ctx,
    'chips',
    variant,
    variant === 'brand' ? 'brand-wall' : 'capability-strip',
    variant === 'brand' ? 'brand' : 'capability'
  );
  const chipLayout = resolved.layout;
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const label = str(p.label ?? p.title ?? p.text ?? (typeof item === 'string' ? item : '')).trim();
      if (!label) return '';
      const href = safeHref(str(p.href));
      if (chipLayout === 'brand') {
        return href
          ? `<a class="brand-chip" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(label)}</a>`
          : `<span class="brand-chip">${escapeHtml(label)}</span>`;
      }
      return `<div>${href ? `<a href="${escapeHtml(ctx.localize(href))}">${escapeHtml(label)}</a>` : escapeHtml(label)}</div>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const listHtml = `<div class="${escapeAttr(resolved.className || (chipLayout === 'brand' ? 'brand-wall' : 'capability-strip'))}">${items.join('')}</div>`;
  const gallery = galleryHtml(props.gallery, ctx, 28);
  const buttons = actionsHtml(props.actions, ctx, 'cta-row', '');
  return {
    html: sectionWrap(ctx, 'chips', surface, `${sectionHead(props)}${listHtml}${gallery}${buttons}`, ' data-hf-block="chips"')
  };
}

function renderCtaBand(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const variant = safeVariant(props.variant);
  const image = safeImageUrl(str(props.image));
  const title = str(props.title).trim();
  const text = str(props.text).trim();
  const eyebrow = str(props.eyebrow).trim();
  const badges = textList(props.badges);
  const badgesHtml = badges.length ? `<div class="hf-cta-badges">${badges.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>` : '';
  const resolved = resolveVariant(
    ctx,
    'cta_band',
    variant,
    variant === 'immersive-bottom' ? 'immersive-bottom' : 'media-band',
    variant === 'immersive-bottom' ? 'immersive-bottom' : 'media-band'
  );
  if (resolved.layout === 'immersive-bottom') {
    const actions = actionsHtml(props.actions, ctx, 'hero-actions', '', true);
    const bg = `<div class="bottom-bg"${bgStyle(image)} role="img" aria-label="${escapeAttr(title)}"></div>`;
    return {
      html: `<section class="${escapeAttr(resolved.className || 'immersive-bottom')}" data-hf-block="cta-band" data-hf-reveal>${bg}<div class="bottom-overlay"></div><div class="container"><div class="glass-card hf-cta-panel">${eyebrow ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${text ? `<p>${escapeHtml(text)}</p>` : ''}${badgesHtml}${actions}</div></div></section>`
    };
  }
  const actions = actionsHtml(props.actions, ctx, 'hero-actions');
  return {
    html: sectionWrap(ctx, 'cta_band', 'standard', `<div class="${escapeAttr(resolved.className || 'media-band')}">${image ? `<div class="band-bg"${bgStyle(image)}></div>` : ''}${eyebrow ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${text ? `<p>${escapeHtml(text)}</p>` : ''}${badgesHtml}${actions}</div>`, ' data-hf-block="cta-band"')
  };
}

function inlineMd(value: unknown, ctx?: RenderContext): string {
  const raw = str(value);
  let out = escapeHtml(raw);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
    const rawHref = href.replace(/&amp;/g, '&');
    const safe = safeHref(rawHref);
    if (!safe) return label;
    const localized = ctx && safe.startsWith('/') ? ctx.localize(safe) : safe;
    return `<a href="${escapeHtml(localized)}">${label}</a>`;
  });
  return out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function paragraphsHtml(value: unknown, ctx: RenderContext | undefined, className = ''): string {
  const raw = str(value).trim();
  if (!raw) return '';
  const cls = className ? ` class="${escapeAttr(className)}"` : '';
  return raw
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p${cls}>${inlineMd(block, ctx).replace(/\r?\n/g, '<br>')}</p>`)
    .join('');
}

function listHtml(value: unknown, ordered: boolean, className = 'feature-list', ctx?: RenderContext): string {
  const items = Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item : str(record(item).label ?? record(item).text))).filter(Boolean)
    : textList(value);
  if (items.length === 0) return '';
  const tag = ordered ? 'ol' : 'ul';
  const cls = className ? ` class="${escapeAttr(className)}"` : '';
  const content = items
    .map((item) => {
      const separator = item.indexOf('|');
      if (separator > 0) {
        return `<li><strong>${inlineMd(item.slice(0, separator).trim(), ctx)}:</strong> ${inlineMd(item.slice(separator + 1).trim(), ctx)}</li>`;
      }
      return `<li>${inlineMd(item, ctx)}</li>`;
    })
    .join('');
  return `<${tag}${cls}>${content}</${tag}>`;
}

function sanitizeCmsHtml(raw: string): string {
  return raw
    .replace(/<(script|style|iframe|object|embed|form|input|button|select|textarea|link|meta)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|select|textarea|link|meta)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function renderProse(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const title = str(props.title);
  const breadcrumbLabel = str(props.breadcrumbLabel) || title;
  const sections = arr(props.sections).map(record);
  const crumb = breadcrumbLabel
    ? `<nav aria-label="Breadcrumb" class="muted"><a href="${escapeAttr(ctx.localize('/'))}">Home</a> / <span>${escapeHtml(breadcrumbLabel)}</span></nav>`
    : '';
  const metaParts: string[] = [];
  if (str(props.lastUpdated)) metaParts.push(`<strong>Last updated:</strong> ${escapeHtml(str(props.lastUpdated))}`);
  if (str(props.version)) metaParts.push(`<strong>Version:</strong> ${escapeHtml(str(props.version))}`);
  const meta = metaParts.length ? `<p>${metaParts.join(' · ')}</p>` : '';
  const sectionsHtml = sections
    .map((section) => {
      const heading = str(section.heading).trim();
      const headers = textList(str(section.tableHeaders).replace(/,/g, '\n'));
      const rows = parseTextRows(section.tableRows);
      const firstBold = section.tableFirstColumnBold === true || section.tableFirstColumnBold === 'yes';
      const table = headers.length || rows.length
        ? `<div class="table-wrap"><table class="compare">${headers.length ? `<thead><tr>${headers.map((head) => `<th>${escapeHtml(head)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((row) => `<tr>${row.map((cell, index) => `<td>${firstBold && index === 0 ? `<strong>${inlineMd(cell, ctx)}</strong>` : inlineMd(cell, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        : '';
      return `${heading ? `<h2>${escapeHtml(heading)}</h2>` : ''}${paragraphsHtml(section.paragraphs, ctx)}${listHtml(section.bullets, section.ordered === true || section.ordered === 'yes', '', ctx)}${table}`;
    })
    .join('');
  return {
    html: `<section class="site-section" data-hf-block="prose"><div class="container policy-content"><h1>${escapeHtml(title)}</h1>${crumb}${meta}${sectionsHtml}</div></section>`
  };
}

function parseTextRows(value: unknown): string[][] {
  const source = Array.isArray(value) ? value.map((item) => str(item)) : textList(value);
  return source
    .map((line) => (line.includes('|') ? line.split('|') : line.split(',')).map((cell) => cell.trim()))
    .filter((row) => row.length > 0);
}

function renderDataTable(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const surface = str(props.surface || props.sectionStyle) || 'standard';
  const head = sectionHead(props);
  const heading = str(props.heading).trim() ? `<h2>${escapeHtml(str(props.heading))}</h2>` : '';
  const headers = Array.isArray(props.headers)
    ? arr(props.headers).map((item) => str(item).trim()).filter(Boolean)
    : textList(str(props.headers).replace(/,/g, '\n'));
  const rows = Array.isArray(props.rows)
    ? arr(props.rows).map((row) => (Array.isArray(row) ? row.map((cell) => str(cell).trim()) : [str(row).trim()]))
    : parseTextRows(props.rows);
  const firstBold = props.firstColumnBold === true || props.firstColumnBold === 'yes';
  const variant = str(props.variant) === 'comparison' ? ' compare--comparison' : str(props.variant) === 'striped' ? ' compare--striped' : '';
  const table = headers.length || rows.length
    ? `<div class="table-wrap"><table class="compare${variant}">${headers.length ? `<thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((row) => `<tr>${row.map((cell, index) => `<td>${firstBold && index === 0 ? `<strong>${inlineMd(cell, ctx)}</strong>` : inlineMd(cell, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : '';
  return {
    html: sectionWrap(ctx, 'data_table', surface, `${head}${heading}${table}`, ' data-hf-block="data-table"')
  };
}

function renderContentForm(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const fields = arr(props.fields).map(record);
  const formKey = safeFormSegment(str(props.formKey) || str(props.inquiryType) || 'content_form');
  const inquiryType = str(props.inquiryType).trim();
  const hiddenFields = record(props.hiddenFields);
  const hiddenInputs = [
    inquiryType ? `<input type="hidden" name="inquiry_type" value="${escapeAttr(inquiryType)}">` : '',
    ...Object.entries(hiddenFields).map(([key, value]) => `<input type="hidden" name="${escapeAttr(key)}" value="${escapeAttr(str(value))}">`)
  ].join('');
  const fieldsHtml = fields
    .map((field) => {
      const name = str(field.name).trim();
      if (!name) return '';
      const label = str(field.label) || name;
      const type = str(field.type) || 'text';
      const required = field.required === true || field.required === 'yes';
      const req = required ? ' required' : '';
      const placeholder = str(field.placeholder) ? ` placeholder="${escapeAttr(str(field.placeholder))}"` : '';
      if (type === 'textarea') {
        return `<label>${escapeHtml(label)}<textarea name="${escapeAttr(name)}" rows="4"${req}${placeholder}></textarea></label>`;
      }
      if (type === 'checkbox') {
        return `<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" name="${escapeAttr(name)}" value="yes"${req} style="margin-top:4px"><span>${escapeHtml(label)}</span></label>`;
      }
      if (type === 'select') {
        const options = (Array.isArray(field.options) ? arr(field.options) : str(field.options).split('|'))
          .map((option) => str(option).trim())
          .filter(Boolean)
          .map((option) => `<option>${escapeHtml(option)}</option>`)
          .join('');
        return `<label>${escapeHtml(label)}<select name="${escapeAttr(name)}"${req}>${options}</select></label>`;
      }
      const inputType = ['text', 'email', 'tel', 'url'].includes(type) ? type : 'text';
      return `<label>${escapeHtml(label)}<input type="${inputType}" name="${escapeAttr(name)}"${req}${placeholder}></label>`;
    })
    .filter(Boolean)
    .join('');
  const formHtml = `<form class="hf-form form-grid" method="post" action="/api/hff/forms/${escapeAttr(formKey)}" data-cms-form data-site="${escapeAttr(ctx.site.key || 'www')}" data-success-message="${escapeAttr(str(props.successMessage) || 'Thank you! Our team will contact you within 24 hours.')}">${hiddenInputs}${fieldsHtml}<button class="btn" type="submit">${escapeHtml(str(props.submitLabel) || 'Submit')}</button><div data-hff-status data-form-result role="status"></div>${str(props.privacyText) ? `<p class="muted">${inlineMd(props.privacyText, ctx)}</p>` : ''}</form>`;
  const asideParts: string[] = [];
  if (str(props.asideEyebrow)) asideParts.push(`<p class="eyebrow">${escapeHtml(str(props.asideEyebrow))}</p>`);
  if (str(props.asideTitle)) asideParts.push(`<h3>${escapeHtml(str(props.asideTitle))}</h3>`);
  if (str(props.asideText).trim()) asideParts.push(paragraphsHtml(props.asideText, ctx, 'muted'));
  const asideStats = arr(props.asideStats)
    .map((item) => {
      if (typeof item === 'string') {
        const [value, ...rest] = item.split('|');
        return { value: str(value).trim(), label: rest.join('|').trim() };
      }
      const row = record(item);
      return { value: str(row.value ?? row.title).trim(), label: str(row.label ?? row.text).trim() };
    })
    .filter((item) => item.value);
  if (asideStats.length) {
    asideParts.push(`<div class="hf-cta-stats">${asideStats.map((item) => `<div><strong>${escapeHtml(item.value)}</strong>${item.label ? `<span>${escapeHtml(item.label)}</span>` : ''}</div>`).join('')}</div>`);
  }
  if (str(props.asideBullets).trim()) asideParts.push(listHtml(props.asideBullets, false, 'feature-list', ctx));
  const steps = arr(props.asideSteps).map(record).filter((step) => str(step.title) || str(step.text));
  if (str(props.asideStepsTitle)) asideParts.push(`<h3 style="margin-top:22px">${escapeHtml(str(props.asideStepsTitle))}</h3>`);
  if (steps.length) {
    asideParts.push(`<div class="timeline">${steps.map((step) => `<div class="timeline-step"><strong>${escapeHtml(str(step.title))}</strong>${step.text ? `<p>${inlineMd(step.text, ctx)}</p>` : ''}</div>`).join('')}</div>`);
  }
  if (str(props.asideAfterTitle)) asideParts.push(`<h3 style="margin-top:22px">${escapeHtml(str(props.asideAfterTitle))}</h3>`);
  if (str(props.asideAfterBullets).trim()) asideParts.push(listHtml(props.asideAfterBullets, false, 'feature-list', ctx));
  if (str(props.asideFootnote).trim()) asideParts.push(`<p class="muted" style="margin-top:16px">${inlineMd(props.asideFootnote, ctx)}</p>`);
  const aside = asideParts.join('');
  const head = `${str(props.eyebrow) ? `<p class="eyebrow">${escapeHtml(str(props.eyebrow))}</p>` : ''}${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}${str(props.description) ? `<p class="muted">${inlineMd(props.description, ctx)}</p>` : ''}`;
  const inner = aside
    ? `<div class="form-with-aside"><div>${head}${formHtml}</div><aside class="aside-card">${aside}</aside></div>`
    : `${head}${formHtml}`;
  return {
    html: sectionWrap(ctx, 'content_form', str(props.surface) || 'standard', inner, ' data-hf-block="content-form"')
  };
}

function safeFormSegment(value: string): string {
  const clean = value.trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(clean) ? clean : 'content_form';
}

function renderCookieSettings(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const title = str(props.title) || 'Cookie Settings';
  const breadcrumbLabel = str(props.breadcrumbLabel) || title;
  const items = arr(props.items).map(record);
  const rows = items
    .map((item) => {
      const key = safeFormSegment(str(item.key));
      const always = item.alwaysOn === true || item.alwaysOn === 'yes';
      return `<div class="cookie-row"><input type="checkbox" id="consent-${escapeAttr(key)}" data-consent-setting="${escapeAttr(key)}"${always ? ' checked disabled' : ''}><label for="consent-${escapeAttr(key)}"><strong>${escapeHtml(str(item.title))}</strong><br><span class="muted">${escapeHtml(str(item.text))}</span></label></div>`;
    })
    .join('');
  const intro = str(props.intro).trim() ? `<p>${inlineMd(props.intro, ctx)}</p>` : '';
  const version = str(props.version).trim() ? `<p class="muted">${escapeHtml(str(props.version))}</p>` : '';
  const inner = `<section class="site-section" data-hf-block="cookie-settings"><div class="container policy-content"><h1>${escapeHtml(title)}</h1><nav aria-label="Breadcrumb" class="muted"><a href="${escapeAttr(ctx.localize('/'))}">Home</a> / <span>${escapeHtml(breadcrumbLabel)}</span></nav>${intro}<p class="muted" data-consent-status>Loading your current preferences...</p><form class="cookie-settings" data-consent-form>${rows}<div class="consent-actions"><button type="button" class="consent-btn" data-consent-action="reject">Reject all</button><button type="button" class="consent-btn" data-consent-action="accept">Accept all</button><button type="submit" class="consent-btn consent-btn-primary">Save my choices</button></div></form>${version}</div></section>`;
  return { html: inner };
}

function renderContentSection(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const layout = safeVariant(str(props.layout)) || 'standard';
  const cards = arr(props.cards).map(record);
  const steps = arr(props.steps).map(record);
  const faq = arr(props.faq).map(record);
  const gallery = arr(props.gallery).map(record);
  const tables = arr(props.tables).map(record);
  const cardsHtml = cards.length
    ? `<div class="grid" style="--cols:${Math.min(4, cards.length)};margin-top:20px">${cards.map((card) => {
        const image = safeImageUrl(str(card.image));
        const title = str(card.title);
        const href = safeHref(str(card.href));
        return `<article class="card">${image ? `<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${escapeHtml(image)}" alt="${escapeHtml(title)}">` : ''}${str(card.eyebrow) ? `<p class="eyebrow">${escapeHtml(str(card.eyebrow))}</p>` : ''}${title ? `<h3>${escapeHtml(title)}</h3>` : ''}${str(card.text) ? `<p>${escapeHtml(str(card.text))}</p>` : ''}${href ? `<a class="btn btn-sm btn-outline" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(str(card.cta) || 'Learn more')}</a>` : ''}</article>`;
      }).join('')}</div>`
    : '';
  const stepsTitle = str(props.stepsTitle) ? `<h2 style="margin-top:36px">${escapeHtml(str(props.stepsTitle))}</h2>` : '';
  const stepsHtml = steps.length
    ? `<div class="process" style="margin-top:20px">${steps.map((step) => `<div class="process-step"><strong>${escapeHtml(str(step.title))}</strong>${str(step.text) ? `<p>${escapeHtml(str(step.text))}</p>` : ''}</div>`).join('')}</div>`
    : '';
  const faqHtml = faq.length
    ? `<div style="margin-top:20px">${faq.map((item) => `<details class="info-card" style="margin-bottom:10px"><summary><strong>${escapeHtml(str(item.question ?? item.title))}</strong></summary><p>${escapeHtml(str(item.answer ?? item.text))}</p></details>`).join('')}</div>`
    : '';
  const galleryHtml = gallery.length
    ? `<div class="gallery-strip" style="margin-top:20px">${gallery.map((item) => {
        const src = safeImageUrl(str(item.src ?? item.image));
        if (!src) return '';
        return `<figure style="margin:0"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${escapeHtml(src)}" alt="${escapeHtml(str(item.alt))}">${str(item.caption) ? `<figcaption class="muted">${escapeHtml(str(item.caption))}</figcaption>` : ''}</figure>`;
      }).join('')}</div>`
    : '';
  const tablesHtml = tables.map((table) => {
    const tableHeading = str(table.heading) ? `<h2>${escapeHtml(str(table.heading))}</h2>` : '';
    const headers = textList(str(table.headers).replace(/,/g, '\n'));
    const rows = parseTextRows(table.rows);
    if (!headers.length && !rows.length) return tableHeading;
    return `${tableHeading}<div class="table-wrap"><table class="compare">${headers.length ? `<thead><tr>${headers.map((head) => `<th>${escapeHtml(head)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${inlineMd(cell, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }).join('');
  const tableHeaders = textList(str(props.tableHeaders).replace(/,/g, '\n'));
  const tableRows = parseTextRows(props.tableRows);
  const tableHtml = tableHeaders.length || tableRows.length
    ? `<div class="table-wrap" style="margin-top:20px"><table class="compare">${tableHeaders.length ? `<thead><tr>${tableHeaders.map((head) => `<th>${escapeHtml(head)}</th>`).join('')}</tr></thead>` : ''}<tbody>${tableRows.map((row) => `<tr>${row.map((cell) => `<td>${inlineMd(cell, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : '';
  const notice = str(props.noticeTitle).trim() || str(props.noticeText).trim()
    ? `<div class="notice-box">${str(props.noticeTitle) ? `<strong>${inlineMd(props.noticeTitle, ctx)}</strong> ` : ''}${inlineMd(props.noticeText, ctx)}</div>`
    : '';
  const buttons = actionsHtml(props.actions, ctx, 'cta-row');
  const content = `${sanitizeCmsHtml(str(props.contentHtml || ''))}${cardsHtml}${faqHtml}${galleryHtml}${tablesHtml}${tableHtml}${notice}${stepsTitle}${stepsHtml}${buttons}`;
  const image = safeImageUrl(str(props.image));
  const imageHtml = image ? `<div class="split-media"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${escapeHtml(image)}" alt="${escapeHtml(str(props.imageAlt) || str(props.title))}"></div>` : '';
  const headingTag = str(props.headingLevel) === 'h1' ? 'h1' : 'h2';
  const head = `${str(props.eyebrow) ? `<p class="eyebrow">${escapeHtml(str(props.eyebrow))}</p>` : ''}${str(props.title) ? `<${headingTag}>${escapeHtml(str(props.title))}</${headingTag}>` : ''}${str(props.subtitle) ? `<p class="muted" style="font-size:16px">${escapeHtml(str(props.subtitle))}</p>` : ''}`;
  if (layout === 'split' || layout === 'split-reverse') {
    return {
      html: `<section class="site-section${layout === 'split-reverse' ? ' site-section--tight' : ''}" data-hf-block="content-section"><div class="container"><div class="split${layout === 'split-reverse' ? ' reverse' : ''}"><div>${head}${content}</div>${imageHtml}</div></div></section>`
    };
  }
  const surface = layout === 'glass-overlap' ? 'glass' : layout === 'muted' ? 'muted' : 'standard';
  return {
    html: sectionWrap(ctx, 'content_section', surface, `${head}${content}`, ' data-hf-block="content-section"')
  };
}

function renderBrandWall(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const row = record(item);
      const name = str(row.title ?? row.name).trim();
      if (!name) return '';
      const image = safeImageUrl(str(row.image ?? row.logo));
      const href = safeHref(str(row.href));
      const inner = `${image ? `<img class="hf-brand-logo" src="${escapeHtml(image)}" alt="${escapeAttr(name)}" loading="lazy">` : `<span class="hf-brand-wordmark">${escapeHtml(name)}</span>`}${row.role ? `<span class="hf-brand-role">${escapeHtml(str(row.role))}</span>` : ''}${row.text ? `<p>${escapeHtml(str(row.text))}</p>` : ''}`;
      return href ? `<a class="hf-brand-card" href="${escapeHtml(ctx.localize(href))}">${inner}</a>` : `<div class="hf-brand-card">${inner}</div>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  return {
    html: sectionWrap(ctx, 'brand_wall', 'standard', `${sectionHead(props)}<div class="hf-brand-wall">${items.join('')}</div>`, ' data-hf-block="brand-wall"')
  };
}

function productCardHtml(item: Record<string, unknown>, ctx: RenderContext): string {
  const row = record(item);
  const title = str(row.title).trim();
  if (!title) return '';
  const href = safeHref(str(row.href));
  const image = safeImageUrl(str(row.image ?? row.cover));
  const cta = str(row.cta).trim() || 'View product';
  const media = href
    ? `<a class="hf-product-media" href="${escapeHtml(ctx.localize(href))}">${image ? `<img src="${escapeHtml(image)}" alt="${escapeAttr(title)}" loading="lazy" decoding="async">` : `<span class="hf-product-placeholder">${escapeHtml(title.slice(0, 1))}</span>`}</a>`
    : image
      ? `<div class="hf-product-media"><img src="${escapeHtml(image)}" alt="${escapeAttr(title)}" loading="lazy" decoding="async"></div>`
      : '';
  return `<article class="hf-product-card">${media}<div class="hf-product-body"><h3>${href ? `<a href="${escapeHtml(ctx.localize(href))}">${escapeHtml(title)}</a>` : escapeHtml(title)}</h3>${row.text ? `<p>${escapeHtml(str(row.text))}</p>` : ''}${href ? `<a class="hf-product-link" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(cta)} &rarr;</a>` : ''}</div></article>`;
}

function renderPagerHtml(props: Record<string, unknown>, ctx: RenderContext): string {
  const pagination = record(props.pagination);
  if (!pagination.enabled) return '';
  const page = Math.max(1, Number(pagination.page) || 1);
  const totalPages = Math.max(1, Number(pagination.totalPages) || 1);
  if (totalPages <= 1) return '';
  const total = Math.max(0, Number(pagination.total) || 0);
  const prevLabel = str(props.pagerPrevLabel).trim() || 'Previous';
  const nextLabel = str(props.pagerNextLabel).trim() || 'Next';
  const infoTemplate = str(props.pagerPageLabel).trim() || 'Page {page} of {totalPages}';
  const info = infoTemplate.replace('{page}', String(page)).replace('{totalPages}', String(totalPages)).replace('{total}', String(total));
  const prevHref = safeHref(str(pagination.prevHref));
  const nextHref = safeHref(str(pagination.nextHref));
  const prev = prevHref
    ? `<a class="hf-pager-btn" href="${escapeHtml(ctx.localize(prevHref))}" rel="prev">&larr; ${escapeHtml(prevLabel)}</a>`
    : `<span class="hf-pager-btn is-disabled" aria-disabled="true">&larr; ${escapeHtml(prevLabel)}</span>`;
  const next = nextHref
    ? `<a class="hf-pager-btn" href="${escapeHtml(ctx.localize(nextHref))}" rel="next">${escapeHtml(nextLabel)} &rarr;</a>`
    : `<span class="hf-pager-btn is-disabled" aria-disabled="true">${escapeHtml(nextLabel)} &rarr;</span>`;
  const numberParts: string[] = [];
  let last = 0;
  for (const entry of arr(pagination.pages)) {
    const row = record(entry);
    const n = Number(row.page) || 0;
    if (n <= 0) continue;
    if (last && n - last > 1) numberParts.push('<span class="hf-pager-gap" aria-hidden="true">…</span>');
    const href = safeHref(str(row.href));
    if (row.current || n === page) {
      numberParts.push(`<span class="hf-pager-page is-active" aria-current="page">${n}</span>`);
    } else if (href) {
      numberParts.push(`<a class="hf-pager-page" href="${escapeHtml(ctx.localize(href))}">${n}</a>`);
    } else {
      numberParts.push(`<span class="hf-pager-page">${n}</span>`);
    }
    last = n;
  }
  return `<nav class="hf-pagination" data-hf-block="pagination" aria-label="Pagination"><div class="hf-pagination-controls">${prev}<div class="hf-pager-pages">${numberParts.join('')}</div>${next}</div><p class="hf-pager-info" aria-live="polite">${escapeHtml(info)}</p></nav>`;
}

function renderProductGrid(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => productCardHtml(record(item), ctx))
    .filter(Boolean);
  if (items.length === 0) {
    return { html: sectionWrap(ctx, 'product_grid', 'standard', `${sectionHead(props)}<p class="hf-muted-note">The product catalogue is being updated. Contact our team for current availability.</p>`, ' data-hf-block="product-grid"') };
  }
  const columns = Math.min(Math.max(Number(props.columns) || 4, 1), 4);
  const viewAllHref = safeHref(str(props.viewAllHref));
  const viewAllLabel = str(props.viewAllLabel).trim();
  const viewAllHtml = viewAllHref && viewAllLabel
    ? `<div class="cta-row hf-product-grid-more"><a class="btn btn-outline" href="${escapeHtml(ctx.localize(viewAllHref))}">${escapeHtml(viewAllLabel)}</a></div>`
    : '';
  const pagerHtml = renderPagerHtml(props, ctx);
  return {
    html: sectionWrap(ctx, 'product_grid', 'standard', `${sectionHead(props)}<div class="hf-product-grid" style="--hf-product-cols:${columns}">${items.join('')}</div>${pagerHtml}${viewAllHtml}`, ' data-hf-block="product-grid"')
  };
}

function renderBrandDetail(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const brand = record(props.brand);
  const brandName = str(brand.name ?? props.title).trim();
  const brandSlug = str(brand.slug ?? '').trim();
  const role = str(props.role).trim();
  const eyebrow = str(props.eyebrow).trim() || 'Brand partner';
  const title = str(props.title).trim() || brandName;
  const lead = str(props.lead).trim();
  const logo = safeImageUrl(str(props.logo ?? brand.logo));
  const image = safeImageUrl(str(props.image));
  const website = safeHref(str(brand.website ?? props.website));
  const websiteLabel = str(props.websiteLabel).trim() || 'Visit brand website';
  const contactLabel = str(props.contactLabel).trim() || 'Contact sales';
  const contactHref = safeHref(str(props.contactHref)) || '/contact';
  const facts = arr(props.facts)
    .map((item) => {
      const row = record(item);
      const value = str(row.value).trim();
      const label = str(row.label).trim();
      return value ? `<div class="hf-brand-fact"><strong>${escapeHtml(value)}</strong>${label ? `<span>${escapeHtml(label)}</span>` : ''}</div>` : '';
    })
    .filter(Boolean);
  const categories = textList(props.categories);
  const storyTitle = str(props.storyTitle).trim();
  const storyLines = str(props.story)
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const highlightsTitle = str(props.highlightsTitle).trim();
  const highlights = textList(props.highlights);
  const products = arr(props.products).map((item) => productCardHtml(record(item), ctx)).filter(Boolean);
  const productsTitle = str(props.productsTitle).trim();
  const productsSubtitle = str(props.productsSubtitle).trim();
  const columns = Math.min(Math.max(Number(props.productsColumns) || 4, 1), 4);
  const scenes = arr(props.scenes)
    .map((item) => {
      const row = record(item);
      const sceneTitle = str(row.title ?? row.name).trim();
      const sceneImage = safeImageUrl(str(row.image));
      const sceneText = str(row.text ?? row.description).trim();
      if (!sceneTitle && !sceneImage) return '';
      const sceneHref = safeHref(str(row.href));
      const sceneCta = str(row.cta).trim() || 'Discover';
      return `<article class="hf-brand-scene">${sceneImage ? `<div class="hf-brand-scene-media"><img src="${escapeHtml(sceneImage)}" alt="${escapeAttr(sceneTitle)}" loading="lazy" decoding="async"></div>` : ''}<div class="hf-brand-scene-body">${
        sceneTitle ? `<h3>${escapeHtml(sceneTitle)}</h3>` : ''
      }${sceneText ? `<p>${escapeHtml(sceneText)}</p>` : ''}${
        sceneHref ? `<a class="hf-brand-scene-link" href="${escapeHtml(ctx.localize(sceneHref))}">${escapeHtml(sceneCta)} &rarr;</a>` : ''
      }</div></article>`;
    })
    .filter(Boolean);
  const sceneColumns = Math.min(Math.max(Number(props.sceneColumns) || 3, 1), 3);
  const logoHtml = logo
    ? `<img src="${escapeHtml(logo)}" alt="${escapeAttr(brandName)}" loading="eager">`
    : `<span class="hf-brand-hero-wordmark">${escapeHtml(brandName.slice(0, 2).toUpperCase())}</span>`;
  const actions: string[] = [];
  if (website) actions.push(`<a class="btn btn-outline" href="${escapeHtml(website)}" target="_blank" rel="noopener">${escapeHtml(websiteLabel)}</a>`);
  actions.push(`<a class="btn" href="${escapeHtml(ctx.localize(contactHref))}">${escapeHtml(contactLabel)}</a>`);
  const heroHtml = `<section class="hf-brand-hero" data-hf-block="brand-detail"${brandSlug ? ` data-hf-brand="${escapeAttr(brandSlug)}"` : ''}>${
    image ? `<div class="hf-brand-hero-bg"${bgStyle(image)} role="img" aria-label="${escapeAttr(brandName)}"></div>` : ''
  }<div class="hf-brand-hero-shade"></div><div class="container"><p class="eyebrow">${escapeHtml(eyebrow)}</p><div class="hf-brand-hero-head"><div class="hf-brand-hero-logo">${logoHtml}</div><div class="hf-brand-hero-copy">${
    title ? `<h1>${escapeHtml(title)}</h1>` : ''
  }${role ? `<span class="hf-brand-badge">${escapeHtml(role)}</span>` : ''}${lead ? `<p class="lead">${escapeHtml(lead)}</p>` : ''}${
    actions.length ? `<div class="hero-actions">${actions.join('')}</div>` : ''
  }</div></div></div></section>`;
  const overviewLabel = str(props.navOverviewLabel).trim() || 'Overview';
  const scenesLabel = str(props.navScenesLabel).trim() || 'Scenes';
  const productsNavLabel = str(props.navProductsLabel).trim() || 'Products';
  const navLinks = [
    `<a href="#brand-overview">${escapeHtml(overviewLabel)}</a>`,
    scenes.length ? `<a href="#brand-scenes">${escapeHtml(scenesLabel)}</a>` : '',
    products.length ? `<a href="#brand-products">${escapeHtml(productsNavLabel)}</a>` : ''
  ]
    .filter(Boolean)
    .join('');
  const subnavHtml = `<div class="hf-brand-subnav"><div class="container hf-brand-subnav-inner"><nav class="hf-brand-subnav-links" aria-label="Brand sections">${navLinks}</nav><a class="btn btn-sm" href="${escapeHtml(ctx.localize(contactHref))}">${escapeHtml(contactLabel)}</a></div></div>`;
  const storyHtml =
    storyLines.length || highlights.length
      ? `<div class="hf-brand-story"><div>${storyTitle || storyLines.length ? `<h2>${escapeHtml(storyTitle || `About ${brandName}`)}</h2>` : ''}${storyLines
          .map((line) => `<p>${escapeHtml(line)}</p>`)
          .join('')}</div>${
          highlights.length
            ? `<aside class="hf-brand-highlights">${highlightsTitle ? `<h3>${escapeHtml(highlightsTitle)}</h3>` : ''}<ul>${highlights
                .map((item) => `<li>${escapeHtml(item)}</li>`)
                .join('')}</ul></aside>`
            : ''
        }</div>`
      : '';
  const detailsHtml = `${facts.length ? `<div class="hf-brand-facts">${facts.join('')}</div>` : ''}${
    categories.length ? `<div class="hf-brand-cats">${categories.map((item) => `<span class="hf-brand-cat">${escapeHtml(item)}</span>`).join('')}</div>` : ''
  }${storyHtml}`;
  const overviewHtml = detailsHtml
    ? `<section class="site-section hf-brand-facts-section" id="brand-overview" data-hf-block="brand-details"><div class="container">${detailsHtml}</div></section>`
    : '';
  const scenesHtml = scenes.length
    ? `<section class="hf-brand-scenes-section" id="brand-scenes" data-hf-block="brand-scenes"><div class="container">${sectionHead({
        eyebrow: props.scenesEyebrow,
        title: props.scenesTitle,
        subtitle: props.scenesSubtitle
      })}<div class="hf-brand-scenes" style="--hf-scene-cols:${sceneColumns}">${scenes.join('')}</div></div></section>`
    : '';
  const productsHtml = products.length
    ? `<section class="site-section hf-brand-products-section" id="brand-products" data-hf-block="brand-products"><div class="container"><div class="hf-brand-products"><div class="section-head"><p class="eyebrow">${escapeHtml(brandName)}</p>${
        productsTitle ? `<h2>${escapeHtml(productsTitle)}</h2>` : ''
      }${productsSubtitle ? `<p>${escapeHtml(productsSubtitle)}</p>` : ''}</div><div class="hf-product-grid" style="--hf-product-cols:${columns}">${products.join('')}</div></div></div></section>`
    : '';
  return { html: `${heroHtml}${subnavHtml}${overviewHtml}${scenesHtml}${productsHtml}` };
}

function renderProductDetail(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const title = str(props.title).trim();
  const images = textList(props.images).map((item) => safeImageUrl(item)).filter(Boolean);
  const mainImage = images[0] || '';
  const params = arr(props.params)
    .map((item) => {
      const row = record(item);
      const label = str(row.label).trim();
      const value = str(row.value).trim();
      return label && value ? `<div class="hf-spec-item"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>` : '';
    })
    .filter(Boolean);
  const datasheet = safeHref(str(props.datasheetUrl));
  const video = safeHref(str(props.videoUrl));
  const descriptionLines = str(props.description)
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const showDescription = props.showDescription !== false && props.showDescription !== 'no';
  const descriptionHtml =
    showDescription && descriptionLines.length
      ? `<div class="hf-product-description">${descriptionLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}</div>`
      : '';
  const highlights = Array.isArray(props.highlights) ? (props.highlights as unknown[]).map((item) => str(item).trim()).filter(Boolean) : [];
  const highlightsHtml = highlights.length
    ? `<ul class="hf-product-highlights hf-pdp-highlights">${highlights
        .map((line, index) => `<li><span class="hf-pdp-step" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><span>${escapeHtml(line)}</span></li>`)
        .join('')}</ul>`
    : '';
  const tags = textList(props.tags);
  const tagsHtml = tags.length ? `<div class="hf-pdp-tags">${tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>` : '';
  const homeLabel = str(props.homeLabel).trim() || 'Home';
  const homeHref = safeHref(str(props.homeHref)) || '/';
  const backHref = safeHref(str(props.backHref)) || '/products';
  const backLabel = str(props.backLabel).trim() || 'Back to products';
  const productsCrumb = str(props.productsLabel).trim() || 'Products';
  const brandName = str(props.brandName).trim();
  const brandSlug = str(props.brandSlug).trim();
  const brandLogo = safeImageUrl(str(props.brandLogo));
  const categoryName = str(props.categoryName).trim();
  const categorySlug = str(props.categorySlug).trim();
  const stockIn = str(props.stockStatus).trim() === 'in_stock';
  const stockLabel = stockIn ? str(props.stockInLabel).trim() || 'In stock' : str(props.stockOutLabel).trim() || 'Check availability';
  const trustItems = textList(props.trustItems);
  const inquireLabel = str(props.inquireLabel).trim() || 'Inquire Now';
  const stockBtnLabel = str(props.stockLabel).trim() || 'Check Stock';
  const datasheetLabel = str(props.datasheetLabel).trim() || 'Download Datasheet';
  const videoLabel = str(props.videoLabel).trim() || 'Watch Video';
  const videoFallback = str(props.videoFallback).trim() || 'Video coming soon';
  const overviewLabel = str(props.overviewLabel).trim() || 'Overview';
  const featuresLabel = str(props.featuresLabel).trim() || 'Highlights';
  const specsLabel = str(props.specsLabel).trim() || 'Specifications';
  const brandHref = brandSlug ? `/brands/${encodeURIComponent(brandSlug)}` : '';
  const categoryHref = categoryName ? `/products?category=${encodeURIComponent(categorySlug || categoryName)}` : '';
  const crumbs = `<nav class="hf-product-crumbs" aria-label="Breadcrumb"><a href="${escapeHtml(ctx.localize(homeHref))}">${escapeHtml(homeLabel)}</a><span aria-hidden="true">/</span><a href="${escapeHtml(ctx.localize('/products'))}">${escapeHtml(productsCrumb)}</a>${
    categoryName ? `<span aria-hidden="true">/</span><a href="${escapeHtml(ctx.localize(categoryHref))}">${escapeHtml(categoryName)}</a>` : ''
  }<span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(title)}</span></nav>`;
  const brandRow = `<div class="hf-product-brand-row">${
    brandName
      ? brandHref
        ? `<a class="hf-product-brand" href="${escapeHtml(ctx.localize(brandHref))}">${brandLogo ? `<img src="${escapeHtml(brandLogo)}" alt="" loading="lazy">` : ''}<span>${escapeHtml(brandName)}</span></a>`
        : `<span class="hf-product-brand">${brandLogo ? `<img src="${escapeHtml(brandLogo)}" alt="" loading="lazy">` : ''}<span>${escapeHtml(brandName)}</span></span>`
      : ''
  }${
    categoryName
      ? `<a class="hf-product-category" href="${escapeHtml(ctx.localize(categoryHref))}">${escapeHtml(categoryName)}</a>`
      : ''
  }<span class="hf-product-stock ${stockIn ? 'hf-product-stock--in' : 'hf-product-stock--out'}">${escapeHtml(stockLabel)}</span></div>`;
  const thumbsHtml =
    images.length > 1
      ? `<div class="hf-product-thumbs">${images
          .map(
            (image, index) =>
              `<button type="button" class="hf-product-thumb${index === 0 ? ' is-active' : ''}" data-hf-gallery-thumb="${escapeHtml(image)}" aria-label="${escapeAttr(title)} ${index + 1}"><img src="${escapeHtml(image)}" alt="" loading="lazy"></button>`
          )
          .join('')}</div>`
      : '';
  const trustHtml = trustItems.length ? `<ul class="hf-product-trust">${trustItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';
  const resources = [
    datasheet ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(ctx.localize(datasheet))}">${escapeHtml(datasheetLabel)}</a>` : '',
    video
      ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(video)}" target="_blank" rel="noopener">${escapeHtml(videoLabel)}</a>`
      : `<span class="hf-muted-note">${escapeHtml(videoFallback)}</span>`
  ]
    .filter(Boolean)
    .join('');
  const mainImageHtml = mainImage
    ? `<img class="hf-product-main-image" src="${escapeHtml(mainImage)}" alt="${escapeAttr(title)}" loading="eager">`
    : '<div class="hf-product-placeholder hf-product-placeholder--large">E2C</div>';
  const navLinks = [
    `<a href="#pdp-overview">${escapeHtml(overviewLabel)}</a>`,
    descriptionHtml || highlightsHtml ? `<a href="#pdp-features">${escapeHtml(featuresLabel)}</a>` : '',
    params.length ? `<a href="#pdp-specs">${escapeHtml(specsLabel)}</a>` : ''
  ]
    .filter(Boolean)
    .join('');
  const navHtml = `<nav class="hf-pdp-nav" aria-label="Product sections"><div class="container hf-pdp-nav-inner"><div class="hf-pdp-nav-links">${navLinks}</div><div class="hf-pdp-nav-actions"><button type="button" class="btn btn-sm" data-open-lead-modal data-lead-subject="Inquiry: ${escapeAttr(title)}">${escapeHtml(inquireLabel)}</button></div></div></nav>`;
  const featuresHtml =
    descriptionHtml || highlightsHtml
      ? `<section class="hf-pdp-section hf-pdp-features" id="pdp-features"><div class="container"><div class="hf-pdp-section-head"><p class="eyebrow">${escapeHtml([brandName, str(props.model)].filter(Boolean).join(' · '))}</p><h2>${escapeHtml(featuresLabel)}</h2></div><div class="hf-pdp-features-grid${descriptionHtml ? '' : ' hf-pdp-features-grid--single'}">${
          descriptionHtml ? `<div class="hf-pdp-prose">${descriptionHtml}</div>` : ''
        }${highlightsHtml}</div></div></section>`
      : '';
  const specsHtml = params.length
    ? `<section class="hf-pdp-section hf-pdp-specs" id="pdp-specs"><div class="container"><div class="hf-pdp-section-head"><p class="eyebrow">${escapeHtml(title)}</p><h2>${escapeHtml(specsLabel)}</h2></div><dl class="hf-spec-grid hf-spec-grid--full">${params.join('')}</dl></div></section>`
    : '';
  return {
    html: `<div class="hf-pdp" data-hf-block="product-detail">${navHtml}<section class="hf-pdp-hero" id="pdp-overview"><div class="container">${crumbs}<div class="hf-product-detail"><div class="hf-product-gallery"><div class="hf-product-stage">${mainImageHtml}</div>${thumbsHtml}</div><div class="hf-product-info">${brandRow}${str(props.eyebrow) ? `<p class="eyebrow">${escapeHtml(str(props.eyebrow))}</p>` : ''}<h1>${escapeHtml(title)}</h1>${str(props.model) ? `<p class="hf-product-model">${escapeHtml(str(props.model))}</p>` : ''}${tagsHtml}<div class="hf-product-actions"><button type="button" class="btn btn-outline" data-open-lead-modal data-lead-subject="Stock check: ${escapeAttr(title)}">${escapeHtml(stockBtnLabel)}</button><button type="button" class="btn" data-open-lead-modal data-lead-subject="Inquiry: ${escapeAttr(title)}">${escapeHtml(inquireLabel)}</button></div><div class="hf-product-resources">${resources}</div>${trustHtml}<p class="hf-product-back"><a href="${escapeHtml(ctx.localize(backHref))}">&larr; ${escapeHtml(backLabel)}</a></p></div></div></div></section>${featuresHtml}${specsHtml}</div>`
  };
}

function renderProductCategories(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const row = record(item);
      const title = str(row.title ?? row.name).trim();
      if (!title) return '';
      const href = safeHref(str(row.href));
      const text = str(row.text).trim();
      const cta = str(row.cta).trim() || 'View products';
      const inner = `<h3>${escapeHtml(title)}</h3>${text ? `<p>${escapeHtml(text)}</p>` : ''}${href ? `<span class="hf-product-link">${escapeHtml(cta)} &rarr;</span>` : ''}`;
      return href
        ? `<a class="hf-product-category" href="${escapeHtml(ctx.localize(href))}">${inner}</a>`
        : `<div class="hf-product-category">${inner}</div>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 6);
  return {
    html: sectionWrap(ctx, 'product_categories', 'standard', `${sectionHead(props)}<div class="hf-product-categories" style="--hf-product-cols:${columns}">${items.join('')}</div>`, ' data-hf-block="product-categories"')
  };
}

function renderVideoStories(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items ?? props.stories ?? props.cards)
    .map((item) => {
      const row = record(item);
      const title = str(row.title).trim();
      if (!title) return '';
      const poster = safeImageUrl(str(row.poster ?? row.image));
      const video = safeImageUrl(str(row.video));
      const caption = str(row.caption ?? row.text).trim();
      const duration = str(row.duration).trim();
      const href = safeHref(str(row.href));
      const cta = str(row.cta).trim();
      const attrs = [
        'data-hf-story',
        `data-title="${escapeAttr(title)}"`,
        caption ? `data-caption="${escapeAttr(caption)}"` : '',
        poster ? `data-poster="${escapeAttr(poster)}"` : '',
        video ? `data-video="${escapeAttr(video)}"` : '',
        href ? `data-href="${escapeAttr(ctx.localize(href))}"` : '',
        cta ? `data-cta="${escapeAttr(cta)}"` : ''
      ]
        .filter(Boolean)
        .join(' ');
      const media = poster
        ? `<img class="hf-story-poster" src="${escapeHtml(poster)}" alt="${escapeAttr(title)}" loading="lazy" decoding="async">`
        : `<span class="hf-story-fallback" aria-hidden="true">${escapeHtml(title.slice(0, 1))}</span>`;
      return `<article class="hf-story-card">
      <button type="button" class="hf-story-media" ${attrs} aria-label="Play story: ${escapeAttr(title)}">
        ${media}
        <span class="hf-story-shade" aria-hidden="true"></span>
        <span class="hf-story-play" aria-hidden="true"><i></i></span>
        ${duration ? `<span class="hf-story-duration">${escapeHtml(duration)}</span>` : ''}
        ${video ? '<span class="hf-story-badge">Video</span>' : ''}
      </button>
      <div class="hf-story-body"><h3>${escapeHtml(title)}</h3>${caption ? `<p>${escapeHtml(caption)}</p>` : ''}${
        href ? `<a class="hf-story-link" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(cta || 'Learn more')} &rarr;</a>` : ''
      }</div>
    </article>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  const surface = props.surface ?? props.sectionStyle ?? 'standard';
  return {
    html: sectionWrap(
      ctx,
      'video_stories',
      surface,
      `${sectionHead(props)}<div class="hf-story-grid" style="--hf-story-cols:${columns}">${items.join('')}</div>`,
      ' data-hf-block="video-stories"'
    )
  };
}

function renderContentCardsBlock(props: Record<string, unknown>, ctx: RenderContext, blockType: string, attr: string): RenderedBlock {
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  const items = arr(props.items)
    .map((item) => {
      const row = record(item);
      const title = str(row.title).trim();
      if (!title) return '';
      const href = safeHref(str(row.href));
      const image = safeImageUrl(str(row.image));
      const text = str(row.text).trim();
      const date = str(row.date).trim();
      const cta = str(row.cta).trim() || 'Read more';
      const media = image
        ? href
          ? `<a class="hf-content-card-media" href="${escapeHtml(ctx.localize(href))}"><img src="${escapeHtml(image)}" alt="${escapeAttr(title)}" loading="lazy" decoding="async"></a>`
          : `<div class="hf-content-card-media"><img src="${escapeHtml(image)}" alt="${escapeAttr(title)}" loading="lazy" decoding="async"></div>`
        : '';
      return `<article class="hf-content-card">${media}<div class="hf-content-card-body">${date ? `<span class="hf-content-card-date">${escapeHtml(date)}</span>` : ''}<h3>${
        href ? `<a href="${escapeHtml(ctx.localize(href))}">${escapeHtml(title)}</a>` : escapeHtml(title)
      }</h3>${text ? `<p>${escapeHtml(text)}</p>` : ''}${
        href ? `<a class="hf-content-card-link" href="${escapeHtml(ctx.localize(href))}">${escapeHtml(cta)} &rarr;</a>` : ''
      }</div></article>`;
    })
    .filter(Boolean);
  if (items.length === 0) {
    const empty = str(props.emptyText).trim() || 'No items are currently published.';
    return { html: sectionWrap(ctx, blockType, 'standard', `${sectionHead(props)}<p class="hf-muted-note">${escapeHtml(empty)}</p>`, ` ${attr}`) };
  }
  return {
    html: sectionWrap(
      ctx,
      blockType,
      'standard',
      `${sectionHead(props)}<div class="hf-content-grid" style="--hf-card-cols:${columns}">${items.join('')}</div>`,
      ` ${attr}`
    )
  };
}

function renderMapEmbed(props: Record<string, unknown>): RenderedBlock {
  const embedUrl = str(props.embedUrl);
  if (!/^https:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/)/i.test(embedUrl)) return { html: '' };
  return {
    html: `<section class="site-section hf-map-section" data-hf-block="map"><div class="container">${props.title ? `<div class="section-head"><h2>${escapeHtml(str(props.title))}</h2></div>` : ''}<div class="hf-map-embed"><iframe src="${escapeAttr(embedUrl)}" title="${escapeAttr(str(props.title) || 'Google Map')}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div></div></section>`
  };
}

export function renderAppBanner(aso: AsoConfig | undefined, locale: string, localize: (href: string) => string): string {
  if (!aso || !aso.appName || aso.smartBanner?.enabled === false) return '';
  const links: string[] = [];
  const iosUrl = safeHref(aso.storeUrls?.ios ?? '');
  const androidUrl = safeHref(aso.storeUrls?.android ?? '');
  if (iosUrl) links.push(`<a href="${escapeHtml(iosUrl)}">App Store</a>`);
  if (androidUrl) links.push(`<a href="${escapeHtml(androidUrl)}">Google Play</a>`);
  if (links.length === 0) return '';
  const meta = [aso.smartBanner?.rating ? `${aso.smartBanner.rating}★` : '', aso.smartBanner?.price || ''].filter(Boolean).join(' · ');
  return `<aside class="hf-app-banner" data-locale="${escapeHtml(locale)}"><div><strong>${escapeHtml(aso.smartBanner?.title || aso.appName)}</strong><span>${escapeHtml(meta || aso.appName)}</span></div><div class="hf-app-banner-links">${links.join('')}</div></aside>`;
}

export function renderBlocks(
  blocks: Block[],
  ctx: RenderContext
): { html: string; faq: { question: string; answer: string }[] } {
  const faqAll: { question: string; answer: string }[] = [];
  const html = blocks
    .map((block) => {
      if (!block || typeof block !== 'object' || typeof block.type !== 'string') return '';
      const props = record(block.props);
      let result: RenderedBlock;
      switch (block.type) {
        case 'hero':
          result = renderHero(props, ctx);
          break;
        case 'media_hero':
          result = renderMediaHero(props, ctx);
          break;
        case 'image_cards':
          result = renderImageCards(props, ctx);
          break;
        case 'chips':
          result = renderChips(props, ctx);
          break;
        case 'media_text':
        case 'image_text':
          result = renderMediaText(props, ctx);
          break;
        case 'cta_band':
          result = renderCtaBand(props, ctx);
          break;
        case 'rich_text':
          result = renderRichText(props, ctx);
          break;
        case 'features':
          result = renderFeatures(props, ctx);
          break;
        case 'cta':
          result = renderCta(props, ctx);
          break;
        case 'faq':
          result = renderFaq(props, ctx);
          break;
        case 'gallery':
          result = renderGallery(props, ctx);
          break;
        case 'cards':
          result = renderCards(props, ctx);
          break;
        case 'form':
          result = renderFormBlock(props, ctx);
          break;
        case 'prose':
          result = renderProse(props, ctx);
          break;
        case 'content_form':
          result = renderContentForm(props, ctx);
          break;
        case 'data_table':
          result = renderDataTable(props, ctx);
          break;
        case 'cookie_settings':
          result = renderCookieSettings(props, ctx);
          break;
        case 'content_section':
          result = renderContentSection(props, ctx);
          break;
        case 'brand_wall':
          result = renderBrandWall(props, ctx);
          break;
        case 'product_grid':
          result = renderProductGrid(props, ctx);
          break;
        case 'product_detail':
          result = renderProductDetail(props, ctx);
          break;
        case 'product_categories':
          result = renderProductCategories(props, ctx);
          break;
        case 'brand_detail':
          result = renderBrandDetail(props, ctx);
          break;
        case 'video_stories':
          result = renderVideoStories(props, ctx);
          break;
        case 'post_list':
          result = renderContentCardsBlock(props, ctx, 'post_list', 'data-hf-block="post-list"');
          break;
        case 'collection_list':
          result = renderContentCardsBlock(props, ctx, 'collection_list', 'data-hf-block="collection-list"');
          break;
        case 'collection_items':
          result = renderContentCardsBlock(props, ctx, 'collection_items', 'data-hf-block="collection-items"');
          break;
        case 'map_embed':
          result = renderMapEmbed(props);
          break;
        default:
          result = { html: `<div class="hf-block-unknown" role="note">Unsupported block: ${escapeHtml(block.type)}</div><!-- unsupported block: ${escapeHtml(block.type)} -->` };
      }
      if (result.faq) faqAll.push(...result.faq);
      return result.html;
    })
    .join('\n');
  return { html, faq: faqAll };
}

export function extractTextFromBlocks(blocks: Block[]): string[] {
  const out: string[] = [];
  const collectString = (value: unknown) => {
    if (typeof value === 'string' && value.trim()) out.push(value.trim());
    else if (Array.isArray(value)) value.forEach(collectString);
  };
  const stack: Block[] = [...blocks];
  while (stack.length) {
    const block = stack.shift();
    if (!block || typeof block !== 'object') continue;
    const props = block.props ?? {};
    for (const key of ['title', 'eyebrow', 'subtitle', 'lead', 'kicker', 'text', 'body', 'description', 'question', 'answer', 'caption', 'label']) {
      collectString(props[key]);
    }
    if (Array.isArray(props.items)) {
      for (const item of props.items) {
        if (item && typeof item === 'object') {
          const p = item as Record<string, unknown>;
          for (const key of ['title', 'subtitle', 'eyebrow', 'text', 'question', 'answer', 'caption', 'description']) collectString(p[key]);
        }
      }
    }
    if (Array.isArray(block.children)) stack.push(...block.children);
  }
  return out;
}

export function normalizeBlocks(body: unknown): Block[] {
  if (Array.isArray(body)) return body as Block[];
  if (body && typeof body === 'object') {
    const recordBody = body as { blocks?: unknown; content?: unknown };
    if (Array.isArray(recordBody.blocks)) return recordBody.blocks as Block[];
    if (Array.isArray(recordBody.content)) return recordBody.content as Block[];
  }
  return [];
}

export function heroImageForBlocks(blocks: Block[]): string {
  for (const block of blocks) {
    if (block?.type === 'hero' || block?.type === 'media_hero') {
      const url = safeImageUrl(str(block.props?.image));
      if (url) return url;
    }
  }
  return '';
}

export function localizeAllBlockHrefs(blocks: Block[], ctx: RenderContext): Block[] {
  const mapHref = (value: unknown): unknown => {
    if (typeof value !== 'string' || !value) return value;
    if (value.startsWith('/')) return ctx.localize(value);
    return value;
  };
  const mapBlock = (block: Block): Block => {
    const props = { ...(block.props ?? {}) };
    if (typeof props.href === 'string') props.href = mapHref(props.href);
    const mapActions = (value: unknown): unknown => {
      if (!Array.isArray(value)) return value;
      return value.map((action) => {
        const a = { ...(action as Record<string, unknown>) };
        if (typeof a.href === 'string') a.href = mapHref(a.href);
        return a;
      });
    };
    if (Array.isArray(props.actions)) props.actions = mapActions(props.actions);
    if (Array.isArray(props.links)) props.links = mapActions(props.links);
    if (Array.isArray(props.items)) {
      props.items = props.items.map((item) => {
        const p = { ...(item as Record<string, unknown>) };
        if (typeof p.href === 'string') p.href = mapHref(p.href);
        if (Array.isArray(p.links)) p.links = mapActions(p.links);
        if (Array.isArray(p.actions)) p.actions = mapActions(p.actions);
        return p;
      });
    }
    return { ...block, props, ...(block.children ? { children: block.children.map(mapBlock) } : {}) };
  };
  return blocks.map(mapBlock);
}
