import type { AsoConfig, Block, SitePayload } from './types';
import { escapeHtml, safeHref, safeImageUrl } from './security';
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

function linkHtml(label: unknown, href: unknown, ctx: RenderContext, variant?: string): string {
  const text = str(label).trim();
  const url = safeHref(str(href));
  if (!text) return '';
  if (!url) return '';
  const localized = ctx.localize(url);
  const kind = safeVariant(variant);
  const buttonClass = !kind || kind === 'primary' ? 'hf-btn' : kind === 'secondary' || kind === 'outline' || kind === 'tertiary' ? 'hf-btn hf-btn-secondary' : `hf-btn hf-btn-${kind}`;
  return `<a class="${buttonClass}" href="${escapeHtml(localized)}">${escapeHtml(text)}</a>`;
}

function actionsHtml(actions: unknown, ctx: RenderContext, className = 'hf-actions'): string {
  const items = arr(actions)
    .map((item) => {
      const a = record(item);
      const variant = str(a.variant) || str(a.style);
      return linkHtml(a.label, a.href, ctx, variant);
    })
    .filter(Boolean);
  return items.length ? `<div class="${escapeHtml(className)}">${items.join('')}</div>` : '';
}

function renderHero(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const image = safeImageUrl(str(props.image));
  const title = str(props.title);
  const body = `
    <div class="hf-hero-inner">
      <div>
        ${props.eyebrow ? `<p class="hf-eyebrow">${escapeHtml(str(props.eyebrow))}</p>` : ''}
        ${title ? `<h1>${escapeHtml(title)}</h1>` : ''}
        ${props.subtitle ? `<p class="hf-lead">${escapeHtml(str(props.subtitle))}</p>` : ''}
        ${actionsHtml(props.actions, ctx)}
      </div>
      ${image ? `<div><img src="${escapeHtml(image)}" alt="${escapeHtml(str(props.imageAlt) || title)}" loading="lazy" decoding="async"></div>` : ''}
    </div>`;
  return { html: `<section class="hf-hero${image ? '' : ' hf-hero-no-image'}"><div class="hf-container">${body}</div></section>` };
}

function renderRichText(props: Record<string, unknown>): RenderedBlock {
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
  const title = str(props.title);
  return {
    html: `<section class="hf-section hf-prose">${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${paragraphs.join('')}</section>`
  };
}

function renderFeatures(props: Record<string, unknown>): RenderedBlock {
  const items = arr(props.items).map((item) => {
    const p = record(item);
    const image = safeImageUrl(str(p.image));
    return `<article class="hf-card">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(str(p.title))}" loading="lazy" decoding="async">` : ''}<h3>${escapeHtml(str(p.title))}</h3>${p.text ? `<p>${escapeHtml(str(p.text))}</p>` : ''}</article>`;
  });
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  return {
    html: `<section class="hf-section">${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}<div class="hf-grid" style="--hf-cols:${columns}">${items.join('')}</div></section>`
  };
}

function renderCta(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  return {
    html: `<section class="hf-section"><div class="hf-cta"><h2>${escapeHtml(str(props.title))}</h2>${props.text ? `<p>${escapeHtml(str(props.text))}</p>` : ''}${actionsHtml(props.actions, ctx)}</div></section>`
  };
}

function renderFaq(props: Record<string, unknown>): RenderedBlock {
  const faq: { question: string; answer: string }[] = [];
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const question = str(p.question).trim();
      const answer = str(p.answer).trim();
      if (!question || !answer) return '';
      faq.push({ question, answer });
      return `<details><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '', faq };
  return {
    html: `<section class="hf-section hf-faq">${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}${items.join('')}</section>`,
    faq
  };
}

function renderGallery(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image));
      if (!image) return '';
      const href = safeHref(str(p.href));
      const localized = href ? ctx.localize(href) : '';
      const img = `<img src="${escapeHtml(image)}" alt="${escapeHtml(str(p.alt) || str(p.caption))}" loading="lazy" decoding="async">`;
      const inner = localized ? `<a href="${escapeHtml(localized)}">${img}</a>` : img;
      return `<figure>${inner}${p.caption ? `<figcaption>${escapeHtml(str(p.caption))}</figcaption>` : ''}</figure>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  return {
    html: `<section class="hf-section">${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}<div class="hf-gallery" style="--hf-cols:${columns}">${items.join('')}</div></section>`
  };
}

function renderImageText(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const image = safeImageUrl(str(props.image));
  return {
    html: `<section class="hf-section"><div class="hf-media-text${props.imagePosition === 'right' ? ' hf-reverse' : ''}">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(str(props.imageAlt) || str(props.title))}" loading="lazy" decoding="async">` : ''}<div class="hf-media-text-body">${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}${str(props.text) ? `<p class="hf-prose">${escapeHtml(str(props.text))}</p>` : ''}${actionsHtml(props.actions, ctx)}</div></div></section>`
  };
}

function renderCards(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const items = arr(props.items)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image));
      const href = safeHref(str(p.href));
      const localized = href ? ctx.localize(href) : '';
      const title = escapeHtml(str(p.title));
      const heading = localized ? `<a href="${escapeHtml(localized)}">${title}</a>` : title;
      return `<article class="hf-card">${image ? `<img src="${escapeHtml(image)}" alt="${title}" loading="lazy" decoding="async">` : ''}<h3>${heading}</h3>${p.text ? `<p>${escapeHtml(str(p.text))}</p>` : ''}</article>`;
    })
    .filter(Boolean);
  if (items.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 4);
  return {
    html: `<section class="hf-section">${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}<div class="hf-grid" style="--hf-cols:${columns}">${items.join('')}</div></section>`
  };
}

function renderFormBlock(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const formKey = str(props.formKey).trim();
  const capability = str(props.capability).trim() === 'auth' ? 'auth' : 'forms';
  if (!formKey || !/^[a-zA-Z0-9_-]{1,64}$/.test(formKey)) return { html: '' };
  const action = capability === 'auth' ? `/api/hff/auth/${formKey}` : `/api/hff/forms/${formKey}`;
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
  const title = str(props.title);
  const text = str(props.text);
  return {
    html: `<section class="hf-section hf-form-section">${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${text ? `<p class="hf-lead">${escapeHtml(text)}</p>` : ''}<form class="hf-form" method="post" action="${escapeHtml(action)}">${hidden}${fields.join('')}<button class="hf-btn" type="submit">${escapeHtml(str(props.submitLabel) || 'Submit')}</button></form></section>`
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
  const media = video
    ? `<video class="hf-media-hero-video" muted loop playsinline preload="metadata"${image ? ` poster="${escapeHtml(image)}"` : ''}><source src="${escapeHtml(video)}" type="video/mp4"></video>`
    : image
      ? `<img class="hf-media-hero-image" src="${escapeHtml(image)}" alt="${escapeHtml(str(props.imageAlt) || title)}" loading="eager" fetchpriority="high" decoding="async">`
      : '';
  const classes = [
    'hf-media-hero',
    variant ? `hf-media-hero--${variant}` : '',
    compact ? 'hf-compact' : '',
    fadeBottom ? 'hf-fade-bottom' : '',
    media ? '' : 'hf-hero-no-image'
  ].filter(Boolean).join(' ');
  const actions = actionsHtml(props.actions, ctx);
  const statsHtml = stats.length ? `<ul class="hf-hero-stats">${stats.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';
  return {
    html: `<section class="${classes}"><div class="hf-container"><div class="hf-media-hero-inner"><div class="hf-media-hero-copy">${eyebrow ? `<p class="hf-eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${kicker ? `<p class="hf-kicker">${escapeHtml(kicker)}</p>` : ''}${title ? `<h1>${escapeHtml(title)}</h1>` : ''}${subtitle ? `<p class="hf-lead">${escapeHtml(subtitle)}</p>` : ''}${actions}${statsHtml}</div>${media ? `<div class="hf-media-hero-media">${media}</div>` : ''}</div></div></section>`
  };
}

function renderImageCards(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const variant = safeVariant(props.variant);
  const sectionStyle = safeVariant(props.sectionStyle);
  const source = arr(props.items).length ? arr(props.items) : arr(props.cards);
  const cards = source
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image));
      const href = safeHref(str(p.href));
      const titleText = escapeHtml(str(p.title));
      const heading = href ? `<a href="${escapeHtml(ctx.localize(href))}">${titleText}</a>` : titleText;
      const title = str(p.title).trim();
      const links = actionsHtml(p.links ?? p.actions, ctx, 'hf-actions hf-card-actions');
      if (!title && !str(p.text) && !image) return '';
      return `<article class="hf-card${variant ? ` hf-card--${variant}` : ''}">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(str(p.imageAlt) || title)}" loading="lazy" decoding="async">` : ''}${p.eyebrow ? `<p class="hf-card-eyebrow">${escapeHtml(str(p.eyebrow))}</p>` : ''}<h3>${heading}</h3>${p.subtitle ? `<p class="hf-card-subtitle">${escapeHtml(str(p.subtitle))}</p>` : ''}${p.text ? `<p>${escapeHtml(str(p.text))}</p>` : ''}${links}</article>`;
    })
    .filter(Boolean);
  if (cards.length === 0) return { html: '' };
  const columns = Math.min(Math.max(Number(props.columns) || 3, 1), 6);
  const header = `${props.eyebrow ? `<p class="hf-eyebrow">${escapeHtml(str(props.eyebrow))}</p>` : ''}${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}${str(props.subtitle) ? `<p class="hf-lead">${escapeHtml(str(props.subtitle))}</p>` : ''}`;
  const sectionClasses = ['hf-section', 'hf-image-cards', sectionStyle ? `hf-section--${sectionStyle}` : ''].filter(Boolean).join(' ');
  return {
    html: `<section class="${sectionClasses}">${header}<div class="hf-grid" style="--hf-cols:${columns}">${cards.join('')}</div>${actionsHtml(props.actions, ctx)}</section>`
  };
}

function renderChips(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const variant = safeVariant(props.variant);
  const surface = safeVariant(props.surface);
  const chips = arr(props.items)
    .map((item) => {
      const p = record(item);
      const label = str(p.label || item).trim();
      if (!label) return '';
      const href = safeHref(str(p.href));
      const inner = href ? `<a href="${escapeHtml(ctx.localize(href))}">${escapeHtml(label)}</a>` : escapeHtml(label);
      return `<li class="hf-chip${variant ? ` hf-chip--${variant}` : ''}">${inner}</li>`;
    })
    .filter(Boolean);
  const gallery = arr(props.gallery)
    .map((item) => {
      const p = record(item);
      const image = safeImageUrl(str(p.image));
      if (!image) return '';
      return `<figure><img src="${escapeHtml(image)}" alt="${escapeHtml(str(p.alt) || str(p.caption))}" loading="lazy" decoding="async">${p.caption ? `<figcaption>${escapeHtml(str(p.caption))}</figcaption>` : ''}</figure>`;
    })
    .filter(Boolean);
  if (chips.length === 0 && gallery.length === 0) return { html: '' };
  const header = `${props.eyebrow ? `<p class="hf-eyebrow">${escapeHtml(str(props.eyebrow))}</p>` : ''}${str(props.title) ? `<h2>${escapeHtml(str(props.title))}</h2>` : ''}${str(props.subtitle) ? `<p class="hf-lead">${escapeHtml(str(props.subtitle))}</p>` : ''}`;
  const sectionClasses = ['hf-section', 'hf-chips', variant ? `hf-chips--${variant}` : '', surface ? `hf-section--${surface}` : ''].filter(Boolean).join(' ');
  return {
    html: `<section class="${sectionClasses}">${header}${chips.length ? `<ul class="hf-chip-list">${chips.join('')}</ul>` : ''}${gallery.length ? `<div class="hf-gallery">${gallery.join('')}</div>` : ''}${actionsHtml(props.actions, ctx)}</section>`
  };
}

function renderMediaText(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const image = safeImageUrl(str(props.image));
  const paragraphs = textList(props.paragraphs ?? props.text).map((item) => `<p>${escapeHtml(item)}</p>`).join('');
  const bullets = textList(props.bullets);
  const bulletsHtml = bullets.length ? `<ul class="hf-bullets">${bullets.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';
  const note = str(props.note).trim();
  const footnote = str(props.footnote).trim();
  const mediaPosition = str(props.mediaPosition || props.imagePosition).trim().toLowerCase();
  const sectionStyle = safeVariant(props.sectionStyle);
  const headOutside = props.headOutside === true || props.headOutside === 'yes' || props.headOutside === 'true';
  const eyebrow = str(props.eyebrow).trim();
  const title = str(props.title).trim();
  const header = `${eyebrow ? `<p class="hf-eyebrow">${escapeHtml(eyebrow)}</p>` : ''}${title ? `<h2>${escapeHtml(title)}</h2>` : ''}`;
  const body = `${headOutside ? '' : header}${paragraphs}${bulletsHtml}${note ? `<p class="hf-note">${escapeHtml(note)}</p>` : ''}${footnote ? `<p class="hf-footnote">${escapeHtml(footnote)}</p>` : ''}${actionsHtml(props.actions, ctx)}`;
  if (!body && !image) return { html: '' };
  const sectionClasses = ['hf-section', 'hf-media-text-section', sectionStyle ? `hf-section--${sectionStyle}` : ''].filter(Boolean).join(' ');
  return {
    html: `<section class="${sectionClasses}">${headOutside && header ? `<div class="hf-section-header">${header}</div>` : ''}<div class="hf-media-text${mediaPosition === 'right' ? ' hf-reverse' : ''}">${image ? `<figure><img src="${escapeHtml(image)}" alt="${escapeHtml(str(props.imageAlt) || str(props.alt) || title)}" loading="lazy" decoding="async"></figure>` : ''}<div class="hf-media-text-body">${body}</div></div></section>`
  };
}

function renderCtaBand(props: Record<string, unknown>, ctx: RenderContext): RenderedBlock {
  const variant = safeVariant(props.variant);
  const image = safeImageUrl(str(props.image));
  const title = str(props.title).trim();
  const text = str(props.text).trim();
  const actions = actionsHtml(props.actions, ctx);
  const bg = image ? `<img class="hf-cta-band-bg" src="${escapeHtml(image)}" alt="" aria-hidden="true" loading="lazy" decoding="async">` : '';
  return {
    html: `<section class="hf-section hf-cta-band-section"><div class="hf-cta-band${variant ? ` hf-cta-band--${variant}` : ''}">${bg}<div class="hf-cta-band-inner">${title ? `<h2>${escapeHtml(title)}</h2>` : ''}${text ? `<p>${escapeHtml(text)}</p>` : ''}${actions}</div></div></section>`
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
          result = renderMediaText(props, ctx);
          break;
        case 'cta_band':
          result = renderCtaBand(props, ctx);
          break;
        case 'rich_text':
          result = renderRichText(props);
          break;
        case 'features':
          result = renderFeatures(props);
          break;
        case 'cta':
          result = renderCta(props, ctx);
          break;
        case 'faq':
          result = renderFaq(props);
          break;
        case 'gallery':
          result = renderGallery(props, ctx);
          break;
        case 'image_text':
          result = renderImageText(props, ctx);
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
    for (const key of ['title', 'eyebrow', 'subtitle', 'text', 'body', 'description', 'lead', 'question', 'answer', 'caption', 'label']) {
      collectString(props[key]);
    }
    if (Array.isArray(props.items)) {
      for (const item of props.items) {
        if (item && typeof item === 'object') {
          const p = item as Record<string, unknown>;
          for (const key of ['title', 'text', 'question', 'answer', 'caption', 'description']) collectString(p[key]);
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
