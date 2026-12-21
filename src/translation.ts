const DEFAULT_REST_URL = 'https://api.hottol.com/laker/api/v1/translate/translate';
const DEFAULT_SENSE_ID = 'CMgagxmKM28ubHGVyFhj3n';
const DEFAULT_FINGERPRINT = 'common';
const DEFAULT_CACHE_TTL = 3600;
const DEFAULT_TIMEOUT_MS = 12000;
const DEFAULT_AI_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';
const DEFAULT_AI_MAX_CHARS = 3000;
const MEMORY_CACHE_MAX = 48;

export type WorkersAiBinding = {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
};

export type TranslationEnv = {
  TRANSLATION_API_TOKEN?: string;
  TRANSLATION_API_URL?: string;
  TRANSLATION_SENSE_ID?: string;
  TRANSLATION_FINGERPRINT?: string;
  TRANSLATION_CACHE_TTL?: string;
  TRANSLATION_TIMEOUT_MS?: string;
  TRANSLATION_AI_MODEL?: string;
  TRANSLATION_AI_MAX_CHARS?: string;
  AI?: WorkersAiBinding;
};

export type RestTranslationConfig = {
  enabled: boolean;
  url: string;
  token: string;
  senseId: string;
  fingerprint: string;
  cacheTtl: number;
  timeoutMs: number;
  aiModel: string;
  aiMaxChars: number;
};

export type TranslationProvider = 'rest' | 'worker-ai';

export type PageTranslationResult = {
  html: string;
  source: 'memory' | 'edge' | 'origin';
  provider?: TranslationProvider;
  stats?: { segments?: number; hits?: number; misses?: number };
};

type MemoryEntry = { html: string; expiresAt: number; provider: TranslationProvider };

const memoryCache = new Map<string, MemoryEntry>();
let restBlockedUntil = 0;

export function restTranslationConfig(env: TranslationEnv): RestTranslationConfig {
  const token = String(env.TRANSLATION_API_TOKEN || '').trim();
  const cacheTtl = Number(env.TRANSLATION_CACHE_TTL ?? DEFAULT_CACHE_TTL);
  const timeoutMs = Number(env.TRANSLATION_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  const aiMaxChars = Number(env.TRANSLATION_AI_MAX_CHARS ?? DEFAULT_AI_MAX_CHARS);
  return {
    enabled: Boolean(token),
    url: String(env.TRANSLATION_API_URL || DEFAULT_REST_URL).trim() || DEFAULT_REST_URL,
    token,
    senseId: String(env.TRANSLATION_SENSE_ID || DEFAULT_SENSE_ID).trim() || DEFAULT_SENSE_ID,
    fingerprint: String(env.TRANSLATION_FINGERPRINT || DEFAULT_FINGERPRINT).trim() || DEFAULT_FINGERPRINT,
    cacheTtl: Number.isFinite(cacheTtl) && cacheTtl >= 30 ? Math.floor(cacheTtl) : DEFAULT_CACHE_TTL,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs >= 1000 ? Math.min(60000, Math.floor(timeoutMs)) : DEFAULT_TIMEOUT_MS,
    aiModel: String(env.TRANSLATION_AI_MODEL || DEFAULT_AI_MODEL).trim() || DEFAULT_AI_MODEL,
    aiMaxChars:
      Number.isFinite(aiMaxChars) && aiMaxChars >= 500
        ? Math.min(6000, Math.floor(aiMaxChars))
        : DEFAULT_AI_MAX_CHARS
  };
}

export function isRestTranslationEnabled(env: TranslationEnv): boolean {
  return restTranslationConfig(env).enabled;
}

export function isWorkerAiEnabled(env: TranslationEnv): boolean {
  return Boolean(env.AI && typeof env.AI.run === 'function');
}

export function isPageTranslationEnabled(env: TranslationEnv): boolean {
  return isRestTranslationEnabled(env) || isWorkerAiEnabled(env);
}

export function translationTargetLang(language: string | null | undefined): string {
  const value = String(language || 'en').trim().toLowerCase();
  if (value.startsWith('zh')) return 'zh';
  const base = value.split('-')[0] || 'en';
  if (base === 'no' || base === 'nb' || base === 'nn') return 'no';
  return base || 'en';
}

export function clearTranslationCachesForTests(): void {
  memoryCache.clear();
  restBlockedUntil = 0;
}

export function normalizeTranslatedHtml(html: string): string {
  const cleaned = String(html || '').replace(/^\uFEFF/, '');
  return cleaned.replace(/^\s*<*\s*(?:&lt;)?\s*!?\s*doctype\s+html\s*(?:&gt;|>)/i, '<!doctype html>');
}

function languageDisplayName(code: string): string {
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'language' });
    return display.of(code) || code;
  } catch {
    return code;
  }
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function getEdgeCache(): Cache | null {
  try {
    const store = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : null;
    return store ?? null;
  } catch {
    return null;
  }
}

function trimMemoryCache(): void {
  while (memoryCache.size > MEMORY_CACHE_MAX) {
    const first = memoryCache.keys().next().value;
    if (!first) break;
    memoryCache.delete(first);
  }
}

function writeMemoryCache(key: string, html: string, ttlSeconds: number, provider: TranslationProvider): void {
  memoryCache.set(key, { html, expiresAt: Date.now() + ttlSeconds * 1000, provider });
  trimMemoryCache();
}

async function edgeCacheMatch(
  key: string
): Promise<{ html: string; provider: TranslationProvider } | null> {
  const store = getEdgeCache();
  if (!store) return null;
  try {
    const response = await store.match(new Request(key));
    if (!response) return null;
    const html = await response.text();
    const provider = response.headers.get('x-e2c-translation-provider') === 'rest' ? 'rest' : 'worker-ai';
    return { html, provider };
  } catch {
    return null;
  }
}

async function edgeCachePut(
  key: string,
  html: string,
  ttlSeconds: number,
  provider: TranslationProvider
): Promise<void> {
  const store = getEdgeCache();
  if (!store) return;
  try {
    await store.put(
      new Request(key),
      new Response(html, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': `public, max-age=${ttlSeconds}`,
          'x-e2c-translation-provider': provider
        }
      })
    );
  } catch {
    // Cache API is best-effort; translation result is still returned.
  }
}

function cacheUrl(config: RestTranslationConfig, lang: string, hash: string): string {
  return `https://e2c-translation-cache.internal/v1/${encodeURIComponent(config.senseId)}/${encodeURIComponent(
    lang
  )}/${hash}`;
}

async function requestRestTranslation(
  config: RestTranslationConfig,
  html: string,
  targetLang: string,
  fetchImpl: typeof fetch
): Promise<{ html: string; stats?: PageTranslationResult['stats'] } | null> {
  if (Date.now() < restBlockedUntil) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const token = config.token.trim();
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      accept: 'application/json'
    };
    if (token.split('.').length === 3) {
      headers.authorization = `Bearer ${token}`;
    } else {
      headers['api-key-token'] = token;
    }
    const response = await fetchImpl(config.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        content: html,
        content_type: 'html',
        to_lang: targetLang,
        from_lang: 'en',
        fingerprint: config.fingerprint
      }),
      signal: controller.signal
    });
    if (response.status === 401 || response.status === 402 || response.status === 403 || response.status === 404) {
      restBlockedUntil = Date.now() + 10 * 60 * 1000;
      return null;
    }
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => null)) as
      | {
          code?: number;
          success?: boolean;
          data?: {
            translation?: unknown;
            stats?: { segments?: number; hits?: number; misses?: number };
          };
        }
      | null;
    if (!payload) return null;
    const errorCode = typeof payload.code === 'number' ? payload.code : undefined;
    if (errorCode === 401 || errorCode === 402 || errorCode === 403) {
      restBlockedUntil = Date.now() + 10 * 60 * 1000;
      return null;
    }
    const ok = errorCode === 0 || errorCode === 200 || payload.success === true;
    const translation = payload.data?.translation;
    if (!ok || typeof translation !== 'string' || !translation.trim()) return null;
    return { html: translation, stats: payload.data?.stats };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------- Workers AI fallback ------------------------- */

function hasLetters(value: string): boolean {
  return /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0370-\u03FF]/.test(value);
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      try {
        return String.fromCodePoint(Number.parseInt(hex, 16));
      } catch {
        return `&#x${hex};`;
      }
    })
    .replace(/&#(\d+);/g, (_match, decimal: string) => {
      try {
        return String.fromCodePoint(Number.parseInt(decimal, 10));
      } catch {
        return `&#${decimal};`;
      }
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function encodeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function encodeHtmlAttr(value: string): string {
  return encodeHtmlText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function isTranslatableSegment(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || !hasLetters(trimmed)) return false;
  if (/^(?:https?:)?\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) return false;
  return true;
}

const HTML_TOKEN_RE =
  /<!--[\s\S]*?-->|<(script|style|noscript|textarea|code|pre|svg)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?[A-Za-z][^>]*>|[^<]+|</gi;

function extractTranslatableParts(html: string): { template: string; segments: string[] } {
  const segments: string[] = [];
  const indexBySource = new Map<string, number>();
  let template = '';
  const skipStack: string[] = [];

  const register = (raw: string): number | null => {
    const decoded = decodeHtmlEntities(raw);
    if (!isTranslatableSegment(decoded)) return null;
    const existing = indexBySource.get(decoded);
    if (existing !== undefined) return existing;
    const index = segments.length;
    segments.push(decoded);
    indexBySource.set(decoded, index);
    return index;
  };

  const marker = (kind: 't' | 'a', index: number) => `\uE000${kind}${index}\uE001`;

  const rewriteTag = (tag: string): string => {
    const lower = tag.toLowerCase();
    if (lower.startsWith('</') || lower.startsWith('<!')) return tag;
    const nameMatch = /^<([a-zA-Z0-9-]+)/.exec(tag);
    const tagName = nameMatch?.[1]?.toLowerCase() || '';
    if (tagName) {
      if (/(?:\stranslate\s*=\s*"no"|\sdata-e2c-no-translate\b)/i.test(tag) && !tag.endsWith('/>')) {
        skipStack.push(tagName);
        return tag;
      }
    }
    let next = tag.replace(/(\s(?:title|alt|placeholder|aria-label)\s*=\s*")([^"]*)(")/gi, (whole, pre: string, value: string, post: string) => {
      const index = register(value);
      if (index === null) return whole;
      return `${pre}${marker('a', index)}${post}`;
    });
    if (
      /^<meta\b/i.test(next) &&
      /(?:name|property)\s*=\s*"(?:description|og:title|og:description|twitter:title|twitter:description)"/i.test(next)
    ) {
      next = next.replace(/(\scontent\s*=\s*")([^"]*)(")/i, (whole, pre: string, value: string, post: string) => {
        const index = register(value);
        if (index === null) return whole;
        return `${pre}${marker('a', index)}${post}`;
      });
    }
    return next;
  };

  let match: RegExpExecArray | null;
  HTML_TOKEN_RE.lastIndex = 0;
  while ((match = HTML_TOKEN_RE.exec(html)) !== null) {
    const token = match[0];
    if (!token) continue;
    if (skipStack.length) {
      template += token;
      if (token.startsWith('</')) {
        const closeName = /^<\/([a-zA-Z0-9-]+)/.exec(token)?.[1]?.toLowerCase();
        if (closeName && closeName === skipStack[skipStack.length - 1]) skipStack.pop();
      } else if (token.startsWith('<') && !token.startsWith('<!') && !token.startsWith('</') && !token.endsWith('/>')) {
        const openName = /^<([a-zA-Z0-9-]+)/.exec(token)?.[1]?.toLowerCase();
        if (openName) skipStack.push(openName);
      }
      continue;
    }
    if (token.startsWith('<!--')) {
      template += token;
      continue;
    }
    if (token.startsWith('<')) {
      if (match[1]) {
        template += token;
        continue;
      }
      template += rewriteTag(token);
      continue;
    }
    const lead = /^\s*/.exec(token)?.[0] || '';
    const trail = /\s*$/.exec(token)?.[0] || '';
    const core = token.slice(lead.length, token.length - trail.length);
    if (!core) {
      template += token;
      continue;
    }
    const index = register(core);
    if (index === null) {
      template += token;
      continue;
    }
    template += `${lead}${marker('t', index)}${trail}`;
  }
  return { template, segments };
}

function parseJsonStringArray(raw: string): string[] | null {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const attempt = (value: string): unknown => {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  };
  let parsed = attempt(trimmed);
  if (!Array.isArray(parsed)) {
    const start = trimmed.indexOf('[');
    const end = trimmed.lastIndexOf(']');
    if (start >= 0 && end > start) parsed = attempt(trimmed.slice(start, end + 1));
  }
  if (!Array.isArray(parsed)) return null;
  return parsed.map((item) => (typeof item === 'string' ? item : item === null || item === undefined ? '' : String(item)));
}

function buildAiBatches(
  segments: string[],
  maxChars: number,
  maxItems: number
): { index: number; text: string }[][] {
  const batches: { index: number; text: string }[][] = [];
  let current: { index: number; text: string }[] = [];
  let currentChars = 0;
  for (let index = 0; index < segments.length; index += 1) {
    const text = segments[index];
    const size = text.length + 4;
    if (current.length && (currentChars + size > maxChars || current.length >= maxItems)) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push({ index, text });
    currentChars += size;
  }
  if (current.length) batches.push(current);
  return batches;
}

function extractAiText(result: unknown, depth = 0): string {
  if (depth > 3) return '';
  if (typeof result === 'string') return result;
  if (!result || typeof result !== 'object') return '';
  const record = result as Record<string, unknown>;
  if (typeof record.response === 'string') return record.response;
  if (typeof record.translated_text === 'string') return record.translated_text;
  if (typeof record.content === 'string') return record.content;
  if (Array.isArray(record.choices) && record.choices.length) {
    const first = record.choices[0] as Record<string, unknown> | null;
    const message = first && typeof first === 'object' ? (first.message as Record<string, unknown> | undefined) : undefined;
    if (message && typeof message.content === 'string') return message.content;
  }
  if (typeof record.result === 'string') return record.result;
  if (record.result && typeof record.result === 'object') {
    return extractAiText(record.result, depth + 1);
  }
  return '';
}

async function requestAiBatch(
  env: TranslationEnv,
  texts: string[],
  language: string,
  targetLang: string,
  config: RestTranslationConfig
): Promise<string[] | null> {
  const ai = env.AI;
  if (!ai) return null;
  const languageName = languageDisplayName(language);
  const systemPrompt =
    'You are a professional website localization translator. Translate every string in the input JSON array from English to the target language. ' +
    'Return ONLY a valid JSON array of translated strings, same length and same order as the input. ' +
    'Do not add explanations, markdown or commentary. Preserve numbers, URLs, email addresses, brand names such as E2C, product model codes and punctuation.';
  const userPrompt = `Target language: ${languageName} (${targetLang}).\nInput JSON array:\n${JSON.stringify(texts)}`;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('worker ai timeout')), config.timeoutMs);
    });
    const result = await Promise.race([
      ai.run(config.aiModel, {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.1,
        max_tokens: Math.min(4096, Math.max(512, Math.ceil(texts.join('').length * 1.8)))
      }),
      timeout
    ]);
    const parsed = parseJsonStringArray(extractAiText(result));
    if (!parsed || parsed.length !== texts.length) return null;
    return parsed;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function requestWorkersAiTranslation(
  env: TranslationEnv,
  html: string,
  language: string,
  targetLang: string,
  config: RestTranslationConfig
): Promise<string | null> {
  if (!isWorkerAiEnabled(env)) return null;
  const { template, segments } = extractTranslatableParts(html);
  if (!segments.length) return html;
  const batches = buildAiBatches(segments, config.aiMaxChars, 40);
  const translated: string[] = new Array(segments.length);
  // Run batches concurrently: a page has multiple batches, sequential LLM calls would take 30s+.
  const results = await Promise.all(
    batches.map((batch) =>
      requestAiBatch(
        env,
        batch.map((item) => item.text),
        language,
        targetLang,
        config
      )
    )
  );
  for (let b = 0; b < batches.length; b += 1) {
    const values = results[b];
    if (!values) return null;
    const batch = batches[b];
    for (let i = 0; i < batch.length; i += 1) {
      const item = batch[i];
      translated[item.index] = values[i] || item.text;
    }
  }
  return template.replace(/\uE000([ta])(\d+)\uE001/g, (_marker, kind: string, rawIndex: string) => {
    const index = Number(rawIndex);
    const value = translated[index] ?? segments[index] ?? '';
    return kind === 'a' ? encodeHtmlAttr(value) : encodeHtmlText(value);
  });
}

export async function translateHtmlPage(
  env: TranslationEnv,
  html: string,
  language: string,
  options: { fetchImpl?: typeof fetch; cacheOnly?: boolean; skipAiFallback?: boolean } = {}
): Promise<PageTranslationResult | null> {
  const config = restTranslationConfig(env);
  const aiEnabled = isWorkerAiEnabled(env);
  if (!config.enabled && !aiEnabled) return null;
  const targetLang = translationTargetLang(language);
  if (!targetLang || targetLang === 'en') return null;
  if (!html.trim()) return null;

  const hash = await sha256Hex(
    `v1|${targetLang}|en|${config.senseId}|${config.fingerprint}|${config.url}|${html}`
  );
  const memoryKey = `${config.senseId}:${targetLang}:${hash}`;
  const now = Date.now();
  const cachedMemory = memoryCache.get(memoryKey);
  if (cachedMemory) {
    if (cachedMemory.expiresAt > now) {
      return { html: normalizeTranslatedHtml(cachedMemory.html), source: 'memory', provider: cachedMemory.provider };
    }
    memoryCache.delete(memoryKey);
  }

  const edgeKey = cacheUrl(config, targetLang, hash);
  const cachedEdge = await edgeCacheMatch(edgeKey);
  if (cachedEdge) {
    const normalized = normalizeTranslatedHtml(cachedEdge.html);
    writeMemoryCache(memoryKey, normalized, config.cacheTtl, cachedEdge.provider);
    return { html: normalized, source: 'edge', provider: cachedEdge.provider };
  }

  if (options.cacheOnly) return null;

  let translated: { html: string; provider: TranslationProvider; stats?: PageTranslationResult['stats'] } | null = null;
  if (config.enabled) {
    const rest = await requestRestTranslation(config, html, targetLang, options.fetchImpl || fetch);
    if (rest) translated = { ...rest, provider: 'rest' };
  }
  if (!translated && aiEnabled && !options.skipAiFallback) {
    const aiHtml = await requestWorkersAiTranslation(env, html, language, targetLang, config);
    if (aiHtml) translated = { html: aiHtml, provider: 'worker-ai' };
  }
  if (!translated) return null;

  const normalized = normalizeTranslatedHtml(translated.html);
  writeMemoryCache(memoryKey, normalized, config.cacheTtl, translated.provider);
  await edgeCachePut(edgeKey, normalized, config.cacheTtl, translated.provider);
  return { html: normalized, source: 'origin', provider: translated.provider, stats: translated.stats };
}
