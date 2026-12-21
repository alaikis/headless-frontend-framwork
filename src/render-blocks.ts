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
  return `<section class="${escapeAttr(className)}"${attrs}${background}><div class="container">${inner}</div></section>`;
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
  const actions = actionsHtml(props.actions, ctx, 'hero-actions');
  const kickerHtml = kicker ? `<span class="hero-kicker">${escapeHtml(kicker)}</span>` : '';
  const statsHtml = stats.length ? `<div class="hero-stats">${stats.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>` : '';
  const videoHtml = video
    ? `<video class="hero-video" autoplay muted loop playsinline preload="metadata"${image ? ` poster="${escapeAttr(image)}"` : ''}><source src="${escapeHtml(video)}" type="video/mp4"></video>`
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
    const decoration = '<div class="hero-3d" aria-hidden="true"><div class="hero-3d-grid"></div><div class="hero-3d-orb hero-3d-orb--a"></div><div class="hero-3d-orb hero-3d-orb--b"></div><div class="hero-3d-ring"></div></div>';
    return {
      html: `<section class="${escapeAttr(resolved.className || 'hero-immersive')}" data-hf-block="media-hero">${videoHtml}${background}<div class="hero-overlay"></div>${decoration}<div class="container">${eyebrow && !kicker ? `<p class="eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${kickerHtml}${title ? `<h1>${escapeHtml(title)}</h1>` : ''}${subtitle ? `<p class="lead">${escapeHtml(subtitle)}</p>` : ''}${actions}${statsHtml}</div></section>`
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
        return `<article class="${cls}" data-hf-card="info">${media}${eyebrowHtml}${titleHtml}${subtitleHtml}${textHtml}${bullets}${noteHtml}${links}${!links && safeHref(str(p.href)) ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(ctx.localize(safeHref(str(p.href))))}">${escapeHtml(str(p.cta) || 'View')}</a>` : ''}</article>`;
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
      html: `<section class="${escapeAttr(resolved.className || 'immersive-bottom')}" data-hf-block="cta-band">${bg}<div class="bottom-overlay"></div><div class="container"><div class="glass-card">${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${text ? `<p>${escapeHtml(text)}</p>` : ''}${actions}</div></div></section>`
    };
  }
  const actions = actionsHtml(props.actions, ctx, 'hero-actions');
  return {
    html: sectionWrap(ctx, 'cta_band', 'standard', `<div class="${escapeAttr(resolved.className || 'media-band')}">${image ? `<div class="band-bg"${bgStyle(image)}></div>` : ''}${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${text ? `<p>${escapeHtml(text)}</p>` : ''}${actions}</div>`, ' data-hf-block="cta-band"')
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
