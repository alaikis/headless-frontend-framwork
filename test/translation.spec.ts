import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearTranslationCachesForTests,
  isRestTranslationEnabled,
  normalizeTranslatedHtml,
  restTranslationConfig,
  translateHtmlPage,
  translationTargetLang
} from '../src/translation';

const env = {
  TRANSLATION_API_TOKEN: 'laker-api-key',
  TRANSLATION_API_URL: 'https://api.hottol.com/laker/api/v1/translate/translate',
  TRANSLATION_SENSE_ID: 'sense_demo',
  TRANSLATION_FINGERPRINT: 'common',
  TRANSLATION_CACHE_TTL: '300',
  TRANSLATION_TIMEOUT_MS: '5000'
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

describe('REST page translation with cache', () => {
  beforeEach(() => {
    clearTranslationCachesForTests();
  });

  afterEach(() => {
    clearTranslationCachesForTests();
    vi.restoreAllMocks();
  });

  it('maps locale tags to translation language codes', () => {
    expect(translationTargetLang('de-DE')).toBe('de');
    expect(translationTargetLang('zh-CN')).toBe('zh');
    expect(translationTargetLang('zh-TW')).toBe('zh');
    expect(translationTargetLang('nb-NO')).toBe('no');
    expect(translationTargetLang('en')).toBe('en');
  });

  it('is disabled unless a REST API token is configured', async () => {
    expect(isRestTranslationEnabled({})).toBe(false);
    expect(restTranslationConfig({}).url).toBe('https://api.hottol.com/laker/api/v1/translate/translate');
    const fetchMock = vi.fn();
    const result = await translateHtmlPage({}, '<p>Hello</p>', 'de', { fetchImpl: fetchMock });
    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls the content-aware REST API once and serves the second request from memory cache', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        code: 0,
        data: {
          translation: '<html><body><p>Hallo</p></body></html>',
          detected_type: 'html',
          stats: { segments: 1, hits: 1, misses: 0 }
        }
      })
    );
    const first = await translateHtmlPage(env, '<html><body><p>Hello</p></body></html>', 'de', {
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(first).toEqual({
      html: '<html><body><p>Hallo</p></body></html>',
      source: 'origin',
      provider: 'rest',
      stats: { segments: 1, hits: 1, misses: 0 }
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(env.TRANSLATION_API_URL);
    expect((init.headers as Record<string, string>)['api-key-token']).toBe('laker-api-key');
    expect(JSON.parse(String(init.body))).toEqual({
      content: '<html><body><p>Hello</p></body></html>',
      content_type: 'html',
      to_lang: 'de',
      from_lang: 'en',
      fingerprint: 'common'
    });

    const second = await translateHtmlPage(env, '<html><body><p>Hello</p></body></html>', 'de', {
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(second?.source).toBe('memory');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('caches separately per target language', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { to_lang: string };
      return jsonResponse({ code: 0, data: { translation: `[${body.to_lang}] Hallo` } });
    });
    await translateHtmlPage(env, '<p>Hello</p>', 'de', { fetchImpl: fetchMock as unknown as typeof fetch });
    await translateHtmlPage(env, '<p>Hello</p>', 'fr', { fetchImpl: fetchMock as unknown as typeof fetch });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('falls back when REST fails and blocks repeated auth failures', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ code: 402, message: 'Unauthorized' }, 402));
    const first = await translateHtmlPage(env, '<p>Hello</p>', 'de', {
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(first).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const second = await translateHtmlPage(env, '<p>Hello again</p>', 'fr', {
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(second).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('skips English and empty HTML', async () => {
    const fetchMock = vi.fn();
    expect(
      await translateHtmlPage(env, '<p>Hello</p>', 'en', { fetchImpl: fetchMock as unknown as typeof fetch })
    ).toBeNull();
    expect(
      await translateHtmlPage(env, '   ', 'de', { fetchImpl: fetchMock as unknown as typeof fetch })
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Workers AI translation fallback', () => {
  beforeEach(() => {
    clearTranslationCachesForTests();
  });

  afterEach(() => {
    clearTranslationCachesForTests();
    vi.restoreAllMocks();
  });

  function aiEnv(runImpl: (model: string, input: Record<string, unknown>) => Promise<unknown>) {
    return { AI: { run: runImpl }, TRANSLATION_AI_MAX_CHARS: '3000' };
  }

  it('translates HTML text and attributes via Workers AI when REST token is absent', async () => {
    const aiRun = vi.fn(async (_model: string, input: Record<string, unknown>) => {
      const messages = input.messages as { role: string; content: string }[];
      const match = /Input JSON array:\n(\[[\s\S]*\])$/.exec(messages[1].content);
      const texts = JSON.parse(match?.[1] || '[]') as string[];
      return { response: JSON.stringify(texts.map((text) => `[de] ${text}`)) };
    });
    const html =
      '<html><head><title>Welcome</title><script>var x="Hello";</script><meta name="description" content="Hello"><style>.a{content:"Hello"}</style></head><body><h1 title="Greeting">Hello</h1><p>Hello <b>World</b></p><img alt="Sun"><div translate="no">Keep me</div><a href="https://example.com">Visit</a></body></html>';
    const first = await translateHtmlPage(aiEnv(aiRun), html, 'de');
    expect(first?.source).toBe('origin');
    expect(first?.provider).toBe('worker-ai');
    expect(first?.html).toContain('<title>[de] Welcome</title>');
    expect(first?.html).toContain('<meta name="description" content="[de] Hello">');
    expect(first?.html).toContain('<h1 title="[de] Greeting">[de] Hello</h1>');
    expect(first?.html).toContain('<p>[de] Hello <b>[de] World</b></p>');
    expect(first?.html).toContain('alt="[de] Sun"');
    expect(first?.html).toContain('href="https://example.com"');
    expect(first?.html).toContain('<script>var x="Hello";</script>');
    expect(first?.html).toContain('<style>.a{content:"Hello"}</style>');
    expect(first?.html).toContain('<div translate="no">Keep me</div>');
    // Deduplicated: Hello, World, Welcome, Greeting, Sun, Visit (6 unique segments in one batch)
    expect(aiRun).toHaveBeenCalledTimes(1);
    const [, input] = aiRun.mock.calls[0] as unknown as [string, Record<string, unknown>];
    const prompt = (input.messages as { content: string }[])[1].content;
    expect(prompt).toContain('Target language: German (de)');
    expect(prompt).toContain('"Welcome","Hello","Greeting","World","Sun","Visit"');

    const second = await translateHtmlPage(aiEnv(aiRun), html, 'de');
    expect(second?.source).toBe('memory');
    expect(second?.provider).toBe('worker-ai');
    expect(aiRun).toHaveBeenCalledTimes(1);
  });

  it('falls back to Workers AI when REST translation fails', async () => {
    const aiRun = vi.fn(async (_model: string, input: Record<string, unknown>) => {
      const messages = input.messages as { content: string }[];
      const match = /Input JSON array:\n(\[[\s\S]*\])$/.exec(messages[1].content);
      const texts = JSON.parse(match?.[1] || '[]') as string[];
      return { response: JSON.stringify(texts.map((text) => `[ai] ${text}`)) };
    });
    const fetchMock = vi.fn(async () => jsonResponse({ code: 402, message: 'Unauthorized' }, 402));
    const first = await translateHtmlPage(env, '<p>Hello</p>', 'de', {
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(first).toBeNull();
    // REST is now circuit-broken; the next page goes straight to Workers AI.
    const fallback = await translateHtmlPage(
      { ...env, AI: { run: aiRun } },
      '<p>Second page</p>',
      'fr',
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );
    expect(fallback?.source).toBe('origin');
    expect(fallback?.provider).toBe('worker-ai');
    expect(fallback?.html).toContain('[ai] Second page');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(aiRun).toHaveBeenCalledTimes(1);
  });

  it('normalizes an escaped doctype returned by the translation provider', () => {
    expect(normalizeTranslatedHtml('<!doctype html&gt;<html lang="de"><body>x</body></html>')).toBe(
      '<!doctype html><html lang="de"><body>x</body></html>'
    );
    expect(normalizeTranslatedHtml('&lt;!DOCTYPE HTML&gt;<html></html>')).toBe('<!doctype html><html></html>');
    expect(normalizeTranslatedHtml('<&lt;!doctype html&gt;<html lang="de"></html>')).toBe(
      '<!doctype html><html lang="de"></html>'
    );
    expect(normalizeTranslatedHtml('<!doctype html><html lang="de"></html>')).toBe(
      '<!doctype html><html lang="de"></html>'
    );
  });

  it('returns null when Workers AI fails or returns malformed output', async () => {
    const aiRun = vi.fn(async () => ({ response: 'not json' }));
    const result = await translateHtmlPage(aiEnv(aiRun), '<p>Hello</p>', 'de');
    expect(result).toBeNull();
    expect(aiRun).toHaveBeenCalledTimes(1);
  });
});

