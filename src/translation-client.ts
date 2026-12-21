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
      crossTab: { enabled: false },
      backgroundUpdate: { enabled: false }
    });
  } catch (e) {
    return;
  }
  var STORAGE_KEY = 'e2c_tr_v2_' + lang;
  var cache = Object.create(null);
  try {
    var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      Object.keys(saved).forEach(function (key) {
        if (typeof saved[key] === 'string' && saved[key]) cache[key] = saved[key];
      });
    }
  } catch (e) {}
  function saveCache() {
    try {
      var keys = Object.keys(cache);
      if (keys.length > 3000) keys = keys.slice(keys.length - 3000);
      var data = {};
      for (var i = 0; i < keys.length; i++) data[keys[i]] = cache[keys[i]];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  var SKIP = 'script,style,noscript,code,pre,svg,textarea,canvas,[translate="no"],[data-e2c-no-translate],.notranslate';
  var attempted = Object.create(null);
  var queuedState = Object.create(null);
  var priorityQueue = [];
  var deferredQueue = [];
  var priorityTimer = null;
  var deferredTimer = null;
  var inFlight = false;
  var textMeta = new WeakMap();
  var attrMeta = new WeakMap();
  var titleOrig = null;
  var timer = null;
  var scrollTimer = null;
  var BATCH_SIZE = 80;

  function isNearViewport(el) {
    try {
      if (!el || !el.getBoundingClientRect) return true;
      var rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      var vh = window.innerHeight || 900;
      return rect.top < vh + 240 && rect.bottom > -240;
    } catch (e) {
      return true;
    }
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      walk(document.body);
      translateTitle();
      translateAttributes(document);
      try { if (document.body) document.body.classList.remove("hf-translating"); } catch (e) {}
    }, 40);
  }

  function translateChunk(chunk) {
    return new Promise(function (resolve) {
      try {
        var stream = client.translateBatchUncached(
          chunk.map(function (text) { return { text: text, fromLang: 'en' }; }),
          lang,
          fp
        );
        (async function () {
          var changed = false;
          try {
            for await (var response of stream) {
              var tr = response && response.translation;
              if (tr && typeof tr === 'object') {
                Object.keys(tr).forEach(function (src) {
                  var value = tr[src];
                  if (typeof value === 'string' && value && value !== src) {
                    cache[src] = value;
                    changed = true;
                  }
                });
              }
              if (response && response.finished) break;
            }
          } catch (e) {}
          if (changed) {
            saveCache();
            schedule();
          } else {
            chunk.forEach(function (text) { delete attempted[text]; delete queuedState[text]; });
            setTimeout(function () { schedule(); }, 15000);
          }
          resolve();
        })();
      } catch (e) {
        chunk.forEach(function (text) { delete attempted[text]; delete queuedState[text]; });
        resolve();
      }
    });
  }

  function drain(list) {
    if (inFlight || list.length === 0) return false;
    inFlight = true;
    var all = list.splice(0, list.length);
    var chunks = [];
    for (var i = 0; i < all.length; i += BATCH_SIZE) {
      chunks.push(all.slice(i, i + BATCH_SIZE));
    }
    Promise.all(chunks.map(function (chunk) { return translateChunk(chunk); })).then(function () {
      inFlight = false;
      if (priorityQueue.length) schedulePriorityFlush();
      else if (deferredQueue.length) scheduleDeferredFlush();
    });
    return true;
  }

  function schedulePriorityFlush() {
    if (priorityTimer || inFlight) return;
    priorityTimer = setTimeout(function () {
      priorityTimer = null;
      if (!drain(priorityQueue) && deferredQueue.length) scheduleDeferredFlush();
    }, 10);
  }

  function scheduleDeferredFlush() {
    if (deferredTimer || inFlight) return;
    var run = function () {
      deferredTimer = null;
      if (priorityQueue.length) {
        schedulePriorityFlush();
        scheduleDeferredFlush();
        return;
      }
      if (!drain(deferredQueue) && deferredQueue.length) scheduleDeferredFlush();
    };
    if (typeof window.requestIdleCallback === 'function') {
      deferredTimer = window.requestIdleCallback(run, { timeout: 1500 });
    } else {
      deferredTimer = setTimeout(run, 220);
    }
  }

  function enqueue(orig, priority) {
    if (attempted[orig]) {
      if (priority && queuedState[orig] === 'd') {
        queuedState[orig] = 'p';
        priorityQueue.push(orig);
        schedulePriorityFlush();
      }
      return;
    }
    attempted[orig] = true;
    if (priority) {
      queuedState[orig] = 'p';
      priorityQueue.push(orig);
      schedulePriorityFlush();
    } else {
      queuedState[orig] = 'd';
      deferredQueue.push(orig);
      scheduleDeferredFlush();
    }
  }

  function lookup(orig, priority) {
    if (!orig || !orig.trim() || !/[A-Za-z]/.test(orig)) return null;
    if (Object.prototype.hasOwnProperty.call(cache, orig)) return cache[orig];
    enqueue(orig, priority !== false);
    return null;
  }

  function translateTextNode(node, priority) {
    var meta = textMeta.get(node);
    if (!meta) {
      var raw = node.nodeValue || '';
      var match = raw.match(/^(\\s*)([\\s\\S]*?)(\\s*)$/);
      meta = { orig: match ? match[2] : raw, lead: match ? match[1] : '', trail: match ? match[3] : '' };
      if (!meta.orig) return;
      textMeta.set(node, meta);
    }
    var tr = lookup(meta.orig, priority);
    var next = meta.lead + (tr || meta.orig) + meta.trail;
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function translateAttr(el, attr, priority) {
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
    var tr = lookup(map[attr], priority);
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
    while ((node = walker.nextNode())) {
      translateTextNode(node, isNearViewport(node.parentElement));
    }
    translateAttributes(root);
  }

  function translateAttributes(root) {
    if (!root || !root.querySelectorAll) return;
    var elements = root.querySelectorAll('[title],[alt],[placeholder],[aria-label]');
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i];
      if (el.closest && el.closest(SKIP)) continue;
      var priority = isNearViewport(el);
      if (el.hasAttribute('title')) translateAttr(el, 'title', priority);
      if (el.hasAttribute('alt')) translateAttr(el, 'alt', priority);
      if (el.hasAttribute('placeholder')) translateAttr(el, 'placeholder', priority);
      if (el.hasAttribute('aria-label')) translateAttr(el, 'aria-label', priority);
    }
    var metas = root.querySelectorAll(
      'meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]'
    );
    for (var j = 0; j < metas.length; j++) translateAttr(metas[j], 'content', true);
  }

  function translateTitle() {
    if (titleOrig === null) titleOrig = document.title;
    if (!titleOrig) return;
    var tr = lookup(titleOrig, true);
    if (tr && document.title !== tr) document.title = tr;
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    walk(document.body);
    translateTitle();
    translateAttributes(document);
    try {
      if (!priorityQueue.length && !deferredQueue.length && document.body) {
        document.body.classList.remove("hf-translating");
      }
      setTimeout(function () {
        try { if (document.body) document.body.classList.remove("hf-translating"); } catch (e) {}
      }, 2500);
    } catch (e) {}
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
    try {
      window.addEventListener('scroll', function () {
        if (scrollTimer) return;
        scrollTimer = setTimeout(function () { scrollTimer = null; schedule(); }, 180);
      }, { passive: true });
      window.addEventListener('resize', function () {
        if (scrollTimer) return;
        scrollTimer = setTimeout(function () { scrollTimer = null; schedule(); }, 220);
      });
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();`;
