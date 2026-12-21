export const TRANSLATION_CLIENT_JS = `(function () {
  var cfg = window.__E2C_I18N__ || {};
  function sdkLang(t) {
    t = (t || 'en').toLowerCase();
    if (t.indexOf('zh') === 0) return 'zh';
    if (t === 'no' || t === 'nb' || t === 'nn') return 'no';
    return t.split('-')[0];
  }
  var lang = sdkLang(cfg.lang || (document.documentElement && document.documentElement.getAttribute('lang')) || 'en');
  if (!lang || lang === 'en') return;
  var SDK = window.LakerTranslation && window.LakerTranslation.TranslationClient;
  if (!SDK) return;
  function currentFingerprint() {
    var p = location.pathname.replace(/^\\/[a-zA-Z]{2}(?:-[a-zA-Z]{2})?(?=\\/|$)/, '');
    var f = p.replace(/\\//g, '.').substring(1);
    return f || 'common';
  }
  var fp = currentFingerprint();
  var client;
  try {
    client = new SDK({
      token: cfg.token,
      senseId: cfg.senseId,
      defaultFromLang: 'en',
      crossTab: { enabled: true },
      backgroundUpdate: { enabled: true }
    });
  } catch (e) {
    return;
  }
  var poolReady = false;
  var poolPromise = null;
  function ensurePool() {
    if (poolReady) return poolPromise;
    poolReady = true;
    try {
      if (client.pool && typeof client.pool.setCurrentLanguage === 'function') {
        poolPromise = client.pool.setCurrentLanguage(lang, fp);
        if (poolPromise && typeof poolPromise.catch === 'function') {
          poolPromise = poolPromise.catch(function () {});
        }
      }
    } catch (e) {}
    return poolPromise;
  }
  ensurePool();

  var SKIP = 'script,style,noscript,code,pre,svg,textarea,canvas,[translate="no"],[data-e2c-no-translate],.notranslate';
  var cache = Object.create(null);
  var pending = Object.create(null);
  var textMeta = new WeakMap();
  var attrMeta = new WeakMap();
  var titleOrig = null;

  function lookup(orig) {
    if (!orig || !orig.trim() || !/[A-Za-z]/.test(orig)) return null;
    if (cache[orig]) return cache[orig];
    try {
      var hit = client.lookupSync(orig, lang, 'en', fp);
      if (hit && hit.found) {
        if (hit.translation) {
          cache[orig] = hit.translation;
          return hit.translation;
        }
        return null;
      }
    } catch (e) {}
    if (!pending[orig]) {
      pending[orig] = true;
      Promise.resolve()
        .then(function () { return client.translate(orig, lang, 'en', fp); })
        .then(function (tr) {
          pending[orig] = false;
          if (tr && tr !== orig) {
            cache[orig] = tr;
            if (titleOrig === orig) {
              try { document.title = tr; } catch (e) {}
            }
            schedule();
          }
        })
        .catch(function () { pending[orig] = false; });
      if (poolInitialized) kickQueue();
    }
    return null;
  }

  function translateTextNode(node) {
    var meta = textMeta.get(node);
    if (!meta) {
      var raw = node.nodeValue || '';
      var match = raw.match(/^(\\s*)([\\s\\S]*?)(\\s*)$/);
      meta = { orig: match ? match[2] : raw, lead: match ? match[1] : '', trail: match ? match[3] : '' };
      if (!meta.orig) return;
      textMeta.set(node, meta);
    }
    var tr = lookup(meta.orig);
    var next = meta.lead + (tr || meta.orig) + meta.trail;
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function translateAttr(el, attr) {
    var map = attrMeta.get(el);
    if (!map) {
      map = {};
      attrMeta.set(el, map);
    }
    if (!map[attr]) {
      var raw = el.getAttribute(attr);
      if (!raw || !raw.trim()) return;
      map[attr] = raw;
    }
    var tr = lookup(map[attr]);
    if (tr && el.getAttribute(attr) !== tr) el.setAttribute(attr, tr);
  }

  function walk(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !/\\S/.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        var parent = node.parentNode;
        if (parent && parent.nodeType === 1 && parent.closest && parent.closest(SKIP)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var node;
    while ((node = walker.nextNode())) translateTextNode(node);
    translateAttributes(root);
  }

  function translateAttributes(root) {
    if (!root || !root.querySelectorAll) return;
    var elements = root.querySelectorAll('[title],[alt],[placeholder],[aria-label]');
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i];
      if (el.closest && el.closest(SKIP)) continue;
      if (el.hasAttribute('title')) translateAttr(el, 'title');
      if (el.hasAttribute('alt')) translateAttr(el, 'alt');
      if (el.hasAttribute('placeholder')) translateAttr(el, 'placeholder');
      if (el.hasAttribute('aria-label')) translateAttr(el, 'aria-label');
    }
    var metas = root.querySelectorAll(
      'meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]'
    );
    for (var j = 0; j < metas.length; j++) translateAttr(metas[j], 'content');
  }

  function translateTitle() {
    if (titleOrig === null) titleOrig = document.title;
    if (!titleOrig) return;
    var tr = lookup(titleOrig);
    if (tr && document.title !== tr) document.title = tr;
  }

  var timer = null;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      walk(document.body);
      translateTitle();
      translateAttributes(document);
    }, 40);
  }

  var started = false;
  var queueTimer = null;
  function kickQueue() {
    if (queueTimer) return;
    queueTimer = setTimeout(function () {
      queueTimer = null;
      try {
        if (client.pool && typeof client.pool.processQueuedRequests === 'function') {
          Promise.resolve(client.pool.processQueuedRequests()).catch(function () {});
        }
      } catch (e) {}
    }, 80);
  }

  var poolInitialized = false;
  function start() {
    if (started) return;
    started = true;
    walk(document.body);
    translateTitle();
    translateAttributes(document);
    try {
      var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
            schedule();
            return;
          }
        }
      });
      if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  try {
    client.onTranslationUpdated(function () { schedule(); });
  } catch (e) {}

  function begin() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
  Promise.resolve(ensurePool()).then(function () { poolInitialized = true; kickQueue(); }, function () { poolInitialized = true; kickQueue(); });
  begin();
})();`;
