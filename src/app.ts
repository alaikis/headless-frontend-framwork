import { Hono } from 'hono';
import type { Context } from 'hono';
import { resolveConfig, type ResolvedConfig } from './config';
import { HeadlessApiError, HeadlessClient } from './client';
import { detectLocaleFromRequest, localizePath, normalizeLocaleTag, readCookie, supportedLocaleCodes } from './i18n';
import { normalizePath, escapeHtml } from './security';
import { renderDocument } from './shell';
import {
  buildAppManifest,
  buildErrorPageHtml,
  buildLlms,
  buildRobots,
  buildSitemap
} from './seo';
import { extractTextFromBlocks, normalizeBlocks } from './render-blocks';
import { TRANSLATION_CLIENT_JS } from './translation-client';
import { LAKER_TRANSLATION_IIFE } from './laker-iife';
import { isPageTranslationEnabled, translateHtmlPage, translationTargetLang, type TranslationEnv } from './translation';
import { E2C_FAVICON_SVG, E2C_LOGO_SVG } from './logo';
import type { ContentResponse, Env, RouteEntry, SearchResponse, SitePayload, SiteResponse } from './types';
import { FRAMEWORK_NAME, FRAMEWORK_VERSION, SPEC_VERSION } from './version';

export interface AppOptions {
  fetchImpl?: typeof fetch;
}

const CACHE_DOCUMENT = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';
const CACHE_DATA = 'public, max-age=0, s-maxage=120, stale-while-revalidate=600';
const CACHE_EDGE_TTL = 300;

function defaultPageCache(): Cache | null {
  try {
    const storage = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return storage?.default ?? null;
  } catch {
    return null;
  }
}

function pageCacheKey(c: Context): Request | null {
  if (c.req.method !== 'GET') return null;
  let requestUrl: URL;
  try {
    requestUrl = new URL(c.req.url);
  } catch {
    return null;
  }
  if (requestUrl.search) return null;
  const cookie = c.req.header('cookie') || '';
  if (/(?:^|;\s*)(?:hff_auth|dis_token|cms_token|appToken)=/.test(cookie)) return null;
  const acceptLanguage = (c.req.header('accept-language') || '').split(',')[0].trim().toLowerCase().slice(0, 16);
  const localeCookie = /(?:^|;\s*)hff_locale=([^;]+)/.exec(cookie)?.[1] || '';
  const keyUrl = new URL('/__hff_html_cache', requestUrl.origin);
  keyUrl.searchParams.set('path', requestUrl.pathname);
  keyUrl.searchParams.set('lang', acceptLanguage);
  if (localeCookie) keyUrl.searchParams.set('loc', localeCookie);
  keyUrl.searchParams.set('v', `${FRAMEWORK_VERSION}-${SPEC_VERSION}`);
  keyUrl.searchParams.set('b', String(Math.floor(Date.now() / 1000 / CACHE_EDGE_TTL)));
  return new Request(keyUrl.toString(), { method: 'GET' });
}

function storedPageResponse(source: Response): Response {
  const headers = new Headers(source.headers);
  headers.set('cache-control', `public, max-age=${CACHE_EDGE_TTL}, stale-while-revalidate=600`);
  return new Response(source.body, { status: source.status, headers });
}

const CLIENT_SCRIPT = `(function(){
  "use strict";
  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}
  if (!reduceMotion) document.documentElement.classList.add("hf-motion");
  function closeMenus(except){
    document.querySelectorAll("details.nav-drop[open], details.lang-switch[open]").forEach(function(details){
      if (details !== except) details.removeAttribute("open");
    });
  }
  function setNavOpen(header, open){
    if (!header) return;
    if (open) header.classList.add("nav-open");
    else header.classList.remove("nav-open");
    var toggle = header.querySelector(".mobile-nav-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  document.querySelectorAll(".mobile-nav-toggle").forEach(function(toggle){
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", function(){
      var header = toggle.closest(".site-header");
      if (!header) return;
      var next = !header.classList.contains("nav-open");
      setNavOpen(header, next);
      if (next) closeMenus(null);
    });
  });
  document.querySelectorAll("video.hero-video").forEach(function(video){
    if (reduceMotion) { try { video.pause(); video.removeAttribute("autoplay"); } catch (e) {} return; }
    function markReady(){ video.classList.add("is-ready"); }
    if (video.readyState >= 2) markReady();
    video.addEventListener("loadeddata", markReady);
    video.addEventListener("canplay", markReady);
    video.addEventListener("playing", markReady);
    try { var playPromise = video.play(); if (playPromise && playPromise.catch) playPromise.catch(function(){}); } catch (e) {}
  });
  document.addEventListener("keydown", function(event){
    if (event.key === "Escape") {
      closeMenus(null);
      document.querySelectorAll(".site-header.nav-open").forEach(function(header){ setNavOpen(header, false); });
    }
  });
  document.addEventListener("click", function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    if (!target.closest("details")) closeMenus(null);
    var openHeader = document.querySelector(".site-header.nav-open");
    if (openHeader && !target.closest(".site-header")) setNavOpen(openHeader, false);
  });
  var routeTimer = null;
  function showRouteLoading(){
    if (routeTimer) return;
    routeTimer = setTimeout(function(){ routeTimer = null; if (document.body) document.body.classList.add("hf-navigating"); }, 120);
  }
  function hideRouteLoading(){
    if (routeTimer) { clearTimeout(routeTimer); routeTimer = null; }
    if (document.body) document.body.classList.remove("hf-navigating");
  }
  document.addEventListener("click", function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    var link = target.closest("a[href]");
    if (!link) return;
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download")) return;
    var href = link.getAttribute("href") || "";
    if (!href || href.charAt(0) === "#" || /^(javascript:|mailto:|tel:)/i.test(href)) return;
    var url;
    try { url = new URL(link.href, location.href); } catch (e) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    showRouteLoading();
  }, true);
  window.addEventListener("pageshow", hideRouteLoading);
  window.addEventListener("beforeunload", function(){ if (routeTimer) { clearTimeout(routeTimer); routeTimer = null; } });
  function notice(form, text, isError){
    var el = form.querySelector("[data-hff-status]");
    if (!el) {
      el = document.createElement("div");
      el.setAttribute("data-hff-status", "");
      el.setAttribute("role", "status");
      form.insertBefore(el, form.firstChild);
    }
    el.className = "hf-notice" + (isError ? " hf-notice--error" : "");
    el.textContent = text;
  }
  var consentCookie = "e2c_consent";
  function readConsent(){
    try {
      var match = document.cookie.match(/(?:^|;\\s*)e2c_consent=([^;]+)/);
      if (!match) return {};
      var parsed = JSON.parse(decodeURIComponent(match[1]));
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) { return {}; }
  }
  function writeConsent(values){
    try { document.cookie = consentCookie + "=" + encodeURIComponent(JSON.stringify(values)) + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
  }
  function applyConsent(inputs, values){
    inputs.forEach(function(input){
      if (input.disabled) return;
      var key = input.getAttribute("data-consent-setting");
      input.checked = key === "necessary" ? true : values[key] === true;
    });
    var status = document.querySelector("[data-consent-status]");
    if (status) status.textContent = "Your preferences are stored on this device.";
  }
  var leadModal = document.getElementById("hf-lead-modal");
  function openLeadModal(subject){
    if (!leadModal) return;
    leadModal.hidden = false;
    document.body.classList.add("hf-modal-open");
    var source = leadModal.querySelector('[name="lead_source"]');
    if (source) source.value = subject || "";
    var first = leadModal.querySelector("input:not([type=hidden]),textarea");
    if (first && first.focus) { try { first.focus(); } catch (e) {} }
  }
  function closeLeadModal(){
    if (!leadModal) return;
    leadModal.hidden = true;
    document.body.classList.remove("hf-modal-open");
  }
  document.addEventListener("click", function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    var trigger = target.closest("[data-open-lead-modal]");
    if (trigger) {
      event.preventDefault();
      openLeadModal(trigger.getAttribute("data-lead-subject") || "");
      return;
    }
    if (target.closest("[data-close-lead-modal]")) { closeLeadModal(); return; }
    var quoteLink = target.closest('a[href="#quote"],a[href="#inquire"]');
    if (quoteLink) { event.preventDefault(); openLeadModal("Quote request"); return; }
    var wa = document.getElementById("hf-whatsapp");
    if (wa) {
      var toggle = target.closest(".hf-whatsapp-toggle");
      if (toggle) {
        var open = wa.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      } else if (!target.closest(".hf-whatsapp")) {
        wa.classList.remove("is-open");
        var t = wa.querySelector(".hf-whatsapp-toggle"); if (t) t.setAttribute("aria-expanded", "false");
      }
    }
  });
  document.addEventListener("keydown", function(event){ if (event.key === "Escape") closeLeadModal(); });
  document.querySelectorAll("[data-hf-gallery-thumb]").forEach(function(button){
    button.addEventListener("click", function(){
      var root = button.closest(".hf-product-detail");
      if (!root) return;
      var main = root.querySelector(".hf-product-main-image");
      if (main) main.setAttribute("src", button.getAttribute("data-hf-gallery-thumb") || "");
      root.querySelectorAll(".hf-product-thumb").forEach(function(el){ el.classList.remove("is-active"); });
      button.classList.add("is-active");
    });
  });
  var revealEls = document.querySelectorAll("[data-hf-reveal]");
  if (revealEls.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach(function(el){ el.classList.add("is-inview"); });
    } else {
      var revealObserver = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-inview");
          revealObserver.unobserve(entry.target);
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
      revealEls.forEach(function(el){ revealObserver.observe(el); });
    }
  }
  if (!reduceMotion && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".hero-immersive").forEach(function(hero){
      if (hero.getAttribute("data-hf-anim") !== "full") return;
      var rafId = 0;
      hero.addEventListener("pointermove", function(event){
        if (rafId) return;
        rafId = requestAnimationFrame(function(){
          rafId = 0;
          var rect = hero.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          var x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
          var y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
          hero.style.setProperty("--hf-mx", x.toFixed(3));
          hero.style.setProperty("--hf-my", y.toFixed(3));
        });
      });
      hero.addEventListener("pointerleave", function(){
        hero.style.setProperty("--hf-mx", "0");
        hero.style.setProperty("--hf-my", "0");
      });
    });
  }
  document.addEventListener("click", function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    var cue = target.closest("[data-hero-scroll]");
    if (!cue) return;
    var hero = cue.closest(".hero-immersive, .media-hero");
    var next = hero ? hero.nextElementSibling : null;
    if (next && next.scrollIntoView) next.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    else window.scrollBy(0, window.innerHeight * 0.85);
  });
  var storyDialog = null;
  function closeStory(){
    if (!storyDialog) return;
    var openVideo = storyDialog.querySelector("video");
    if (openVideo) { try { openVideo.pause(); } catch (e) {} }
    storyDialog.remove();
    storyDialog = null;
    document.body.classList.remove("hf-modal-open");
  }
  function openStory(trigger){
    closeStory();
    var title = trigger.getAttribute("data-title") || "";
    var caption = trigger.getAttribute("data-caption") || "";
    var poster = trigger.getAttribute("data-poster") || "";
    var video = trigger.getAttribute("data-video") || "";
    var href = trigger.getAttribute("data-href") || "";
    var cta = trigger.getAttribute("data-cta") || "Learn more";
    var dialog = document.createElement("div");
    dialog.className = "hf-story-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    var media = "";
    if (video) {
      media = '<video class="hf-story-dialog-media" controls playsinline autoplay' + (poster ? ' poster="' + poster.replace(/"/g, "&quot;") + '"' : '') + ' src="' + video.replace(/"/g, "&quot;") + '"></video>';
    } else if (poster) {
      media = '<img class="hf-story-dialog-media" src="' + poster.replace(/"/g, "&quot;") + '" alt="">';
    }
    dialog.innerHTML = '<div class="hf-story-dialog-card"><button type="button" class="hf-story-dialog-close" aria-label="Close" data-story-close>&times;</button><div class="hf-story-dialog-media-wrap">' + media + '</div><div class="hf-story-dialog-body"><h3></h3><p></p>' + (href ? '<a class="btn btn-sm" data-story-link href=""></a>' : '') + '</div></div>';
    dialog.querySelector(".hf-story-dialog-body h3").textContent = title;
    var captionEl = dialog.querySelector(".hf-story-dialog-body p");
    if (caption) captionEl.textContent = caption; else if (captionEl) captionEl.remove();
    if (href) {
      var linkEl = dialog.querySelector("[data-story-link]");
      if (linkEl) { linkEl.setAttribute("href", href); linkEl.textContent = cta; }
    }
    dialog.addEventListener("click", function(clickEvent){
      if (clickEvent.target === dialog || (clickEvent.target instanceof Element && clickEvent.target.closest("[data-story-close]"))) closeStory();
    });
    document.body.appendChild(dialog);
    storyDialog = dialog;
    document.body.classList.add("hf-modal-open");
    var storyVideo = dialog.querySelector("video");
    if (storyVideo) { try { var pr = storyVideo.play(); if (pr && pr.catch) pr.catch(function(){}); } catch (e) {} }
    var closeBtn = dialog.querySelector("[data-story-close]");
    if (closeBtn && closeBtn.focus) { try { closeBtn.focus(); } catch (e) {} }
  }
  document.addEventListener("click", function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    var trigger = target.closest("[data-hf-story]");
    if (trigger) { event.preventDefault(); openStory(trigger); }
  });
  document.addEventListener("keydown", function(event){ if (event.key === "Escape" && storyDialog) closeStory(); });
  var cookieBanner = document.getElementById("hf-cookie-banner");
  if (cookieBanner) {
    try {
      if (!document.cookie.match(/(?:^|;\\s*)e2c_consent=/)) cookieBanner.hidden = false;
    } catch (e) {}
    cookieBanner.querySelectorAll("[data-cookie-action]").forEach(function(button){
      button.addEventListener("click", function(){
        var accept = button.getAttribute("data-cookie-action") === "accept";
        try { writeConsent({ necessary: true, analytics: accept, marketing: accept }); } catch (e) {}
        if (accept && typeof window.__e2cAnalyticsEnable === "function") window.__e2cAnalyticsEnable();
        if (!accept && typeof window.__e2cAnalyticsDisable === "function") window.__e2cAnalyticsDisable();
        cookieBanner.hidden = true;
      });
    });
  }
  var consentInputs = Array.prototype.slice.call(document.querySelectorAll("[data-consent-setting]"));
  if (consentInputs.length) {
    var consentValues = readConsent();
    applyConsent(consentInputs, consentValues);
    document.querySelectorAll("[data-consent-action]").forEach(function(button){
      button.addEventListener("click", function(){
        var action = button.getAttribute("data-consent-action");
        var next = {};
        consentInputs.forEach(function(input){
          var key = input.getAttribute("data-consent-setting");
          if (!key) return;
          if (input.disabled || key === "necessary") next[key] = true;
          else if (action === "accept") next[key] = true;
          else if (action === "reject") next[key] = false;
          else next[key] = !!input.checked;
        });
        writeConsent(next);
        applyConsent(consentInputs, next);
        if (next.analytics && typeof window.__e2cAnalyticsEnable === "function") window.__e2cAnalyticsEnable();
        if (!next.analytics && typeof window.__e2cAnalyticsDisable === "function") window.__e2cAnalyticsDisable();
      });
    });
    var consentForm = document.querySelector("[data-consent-form]");
    if (consentForm) {
      consentForm.addEventListener("submit", function(event){
        event.preventDefault();
        var next = {};
        consentInputs.forEach(function(input){
          var key = input.getAttribute("data-consent-setting");
          if (!key) return;
          next[key] = input.disabled || key === "necessary" ? true : !!input.checked;
        });
        writeConsent(next);
        applyConsent(consentInputs, next);
        if (next.analytics && typeof window.__e2cAnalyticsEnable === "function") window.__e2cAnalyticsEnable();
        if (!next.analytics && typeof window.__e2cAnalyticsDisable === "function") window.__e2cAnalyticsDisable();
      });
    }
  }
  document.querySelectorAll("form.hf-form").forEach(function(form){
    form.addEventListener("submit", function(event){
      var action = form.getAttribute("action") || "";
      if (!action.startsWith("/api/hff/") || typeof fetch !== "function") return;
      event.preventDefault();
      var payload = {};
      new FormData(form).forEach(function(value, key){ payload[key] = String(value); });
      notice(form, "Sending...", false);
      fetch(action, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload)
      }).then(function(res){ return res.json().then(function(data){ return { ok: res.ok, status: res.status, data: data }; }); }).then(function(result){
        if (result.ok && result.data && result.data.ok) {
          notice(form, form.getAttribute("data-success-message") || "Thank you. Your submission was received.", false);
          form.reset();
          return;
        }
        if (result.status === 401) {
          var returnTo = encodeURIComponent(window.location.pathname + window.location.search);
          var externalLogin = document.documentElement.getAttribute("data-login-path") || "";
          if (externalLogin) { window.location.assign(externalLogin); return; }
          window.location.assign("/login?returnTo=" + returnTo);
          return;
        }
        var message = result.data && typeof result.data.error === "string" ? result.data.error : "Submission failed. Please try again.";
        notice(form, message, true);
      }).catch(function(){
        notice(form, "Submission failed. Please try again.", true);
      });
    });
  });
  var hfAnalytics = {
    enabled: false,
    pageSent: false,
    leaveSent: false,
    pageStartedAt: Date.now(),
    vitals: { lcp: 0, cls: 0, inp: 0 },
    sessionKey: "e2c_analytics_session",
    siteKey: function(){
      return (document.body && document.body.getAttribute("data-site")) || window.__E2C_SITE__ || "www";
    },
    sessionId: function(){
      try {
        var id = sessionStorage.getItem(hfAnalytics.sessionKey);
        if (!id) {
          id = "s_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
          sessionStorage.setItem(hfAnalytics.sessionKey, id);
        }
        return id;
      } catch (e) { return "s_anonymous"; }
    },
    collect: function(event, extra){
      if (!hfAnalytics.enabled) return;
      try {
        var params = new URLSearchParams(location.search);
        var body = {
          site: hfAnalytics.siteKey(),
          event: event,
          path: (location.pathname || "/"),
          title: (document.title || "").slice(0, 300),
          referrer: (document.referrer || "").slice(0, 1000),
          utmSource: (params.get("utm_source") || "").slice(0, 200),
          utmMedium: (params.get("utm_medium") || "").slice(0, 200),
          utmCampaign: (params.get("utm_campaign") || "").slice(0, 200),
          utmTerm: (params.get("utm_term") || "").slice(0, 200),
          utmContent: (params.get("utm_content") || "").slice(0, 200),
          screen: ((window.screen && window.screen.width) || 0) + "x" + ((window.screen && window.screen.height) || 0),
          language: (document.documentElement.lang || "en").slice(0, 20),
          sessionId: hfAnalytics.sessionId(),
          viewport: ((window.innerWidth || 0) + "x" + (window.innerHeight || 0)),
          meta: extra || {}
        };
        var payload = JSON.stringify(body);
        if (navigator.sendBeacon) {
          navigator.sendBeacon("/api/public/analytics/collect", new Blob([payload], { type: "application/json" }));
        } else {
          fetch("/api/public/analytics/collect", { method: "POST", headers: { "content-type": "application/json" }, body: payload, keepalive: true }).catch(function(){});
        }
      } catch (e) {}
    },
    sendLeave: function(){
      if (!hfAnalytics.enabled || hfAnalytics.leaveSent) return;
      hfAnalytics.leaveSent = true;
      var duration = Math.max(0, Date.now() - hfAnalytics.pageStartedAt);
      hfAnalytics.collect("page_leave", { durationMs: duration, engagementMs: duration, path: location.pathname });
    },
    sendVitals: function(){
      if (!hfAnalytics.enabled) return;
      var v = hfAnalytics.vitals;
      if (!v.lcp && !v.cls && !v.inp) return;
      hfAnalytics.collect("web_vital", { lcp: v.lcp, cls: v.cls, inp: v.inp, path: location.pathname });
    },
    enable: function(){
      if (hfAnalytics.enabled) return;
      hfAnalytics.enabled = true;
      if (!hfAnalytics.pageSent) {
        hfAnalytics.pageSent = true;
        hfAnalytics.pageStartedAt = Date.now();
        hfAnalytics.collect("page_view", {});
      }
    },
    disable: function(){ hfAnalytics.enabled = false; }
  };
  window.__e2cAnalyticsEnable = function(){ hfAnalytics.enable(); };
  window.__e2cAnalyticsDisable = function(){ hfAnalytics.disable(); };
  window.e2cTrack = function(event, extra){
    if (typeof event === "string" && /^[a-z][a-z0-9_]{1,50}$/.test(event)) hfAnalytics.collect(event, extra || {});
  };
  document.addEventListener("click", function(event){
    if (!hfAnalytics.enabled) return;
    var target = event.target;
    if (!target || !target.closest) return;
    var link = target.closest("a");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    var text = (link.textContent || "").trim().slice(0, 80);
    try {
      var url = new URL(href, location.href);
      if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname !== location.hostname) {
        hfAnalytics.collect("outbound_click", { href: url.href.slice(0, 300), text: text });
        return;
      }
      if (/\\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|csv)(\\?|$)/i.test(url.pathname)) {
        hfAnalytics.collect("file_download", { href: url.href.slice(0, 300), text: text });
        return;
      }
    } catch (e) {}
    if (link.classList.contains("btn") || link.classList.contains("hf-btn") || link.classList.contains("ws-site-button")) {
      hfAnalytics.collect("cta_click", { text: text, href: href.slice(0, 200) });
    }
  }, true);
  var scrollMarks = { 25: false, 50: false, 75: false, 100: false };
  window.addEventListener("scroll", function(){
    if (!hfAnalytics.enabled) return;
    var doc = document.documentElement;
    var max = doc.scrollHeight - (window.innerHeight || 0);
    if (max <= 0) return;
    var pct = Math.min(100, Math.round(((window.scrollY || 0) / max) * 100));
    [25, 50, 75, 100].forEach(function(mark){
      if (!scrollMarks[mark] && pct >= mark) {
        scrollMarks[mark] = true;
        hfAnalytics.collect("scroll_depth", { percent: mark, path: location.pathname });
      }
    });
  }, { passive: true });
  document.addEventListener("submit", function(event){
    if (!hfAnalytics.enabled) return;
    var form = event.target;
    if (!form || !form.matches || !form.matches("form.hf-form, [data-cms-form]")) return;
    var subject = "";
    try {
      var subjectField = form.querySelector('[name="subject"]');
      subject = subjectField ? String(subjectField.value || "") : "";
    } catch (e) {}
    hfAnalytics.collect("form_submit", { page: location.pathname, subject: subject.slice(0, 80) });
  }, true);
  try {
    new PerformanceObserver(function(list){
      var entries = list.getEntries();
      var last = entries[entries.length - 1];
      if (last) hfAnalytics.vitals.lcp = Math.round(last.startTime || 0);
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch (e) {}
  try {
    new PerformanceObserver(function(list){
      list.getEntries().forEach(function(entry){
        if (!entry.hadRecentInput) hfAnalytics.vitals.cls = Number((hfAnalytics.vitals.cls + (entry.value || 0)).toFixed(4));
      });
    }).observe({ type: "layout-shift", buffered: true });
  } catch (e) {}
  try {
    new PerformanceObserver(function(list){
      list.getEntries().forEach(function(entry){
        if ((entry.duration || 0) > hfAnalytics.vitals.inp) hfAnalytics.vitals.inp = Math.round(entry.duration || 0);
      });
    }).observe({ type: "event", buffered: true, durationThreshold: 40 });
  } catch (e) {}
  window.addEventListener("pagehide", function(){ hfAnalytics.sendLeave(); hfAnalytics.sendVitals(); });
  document.addEventListener("visibilitychange", function(){
    if (document.visibilityState === "hidden") { hfAnalytics.sendLeave(); hfAnalytics.sendVitals(); }
  });
  if (readConsent().analytics === true) hfAnalytics.enable();
})();`;

function originFor(c: Context, config: ResolvedConfig): string {
  try {
    const requestUrl = new URL(c.req.url);
    const host = requestUrl.hostname.toLowerCase();
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.workers.dev')) {
      return requestUrl.origin;
    }
  } catch {
    // fall back to configured origin
  }
  const configured = config.publicOrigin.replace(/\/+$/, '');
  if (configured) return configured;
  try {
    return new URL(c.req.url).origin;
  } catch {
    return '';
  }
}

function html(c: Context, body: string, status = 200, cacheControl?: string) {
  const headers: Record<string, string> = {
    'content-type': 'text/html; charset=utf-8',
    'x-headless-framework': FRAMEWORK_VERSION,
    'x-headless-spec-version': SPEC_VERSION
  };
  if (cacheControl) headers['cache-control'] = cacheControl;
  return new Response(body, { status, headers });
}

function text(c: Context, body: string, contentType: string, cacheControl: string) {
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': contentType,
      'cache-control': cacheControl,
      'x-headless-framework': FRAMEWORK_VERSION
    }
  });
}

function json(c: Context, body: unknown, status = 200, cacheControl?: string) {
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'x-headless-framework': FRAMEWORK_VERSION
  };
  if (cacheControl) headers['cache-control'] = cacheControl;
  return new Response(JSON.stringify(body), { status, headers });
}

async function loadSiteSafe(client: HeadlessClient, locale: string, bypassCache: boolean): Promise<SitePayload> {
  const response: SiteResponse = await client.site(locale, bypassCache);
  if (!response || !response.site) throw new HeadlessApiError(502, 'Invalid site payload from headless backend', '/site');
  return response.site;
}

function localePathFor(path: string, locale: string, site: SitePayload): string {
  const defaultLocale = normalizeLocaleTag(site.defaultLocale || 'en');
  const supported = supportedLocaleCodes(site.locales, defaultLocale);
  const canonical = path || '/';
  return localizePath(canonical, locale, defaultLocale, supported);
}

async function renderErrorDocument(
  c: Context,
  client: HeadlessClient,
  config: ResolvedConfig,
  site: SitePayload | null,
  locale: string,
  path: string,
  status: number,
  title: string,
  message: string,
  noIndex = true
): Promise<Response> {
  if (!site) {
    return html(c, buildErrorPageHtml(status, title, message), status, 'no-store');
  }
  const origin = originFor(c, config);
  const content: ContentResponse = {
    title,
    description: message,
    seo: { noIndex: true },
    body: { blocks: [] }
  };
  const doc = renderDocument({
    config,
    site,
    content,
    locale,
    path,
    canonicalPath: localePathFor(path, locale, site),
    origin,
    status,
    noIndex,
    customBodyHtml: `<section class="hf-error"><h1>${escapeHtml(status)}</h1><p>${escapeHtml(message)}</p></section>`
  });
  return html(c, doc, status, 'no-store');
}

async function readCapabilityBody(c: Context): Promise<Record<string, string>> {
  const contentType = c.req.header('content-type') || '';
  let raw: Record<string, unknown> = {};
  if (contentType.includes('application/json')) {
    raw = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  } else {
    raw = (await c.req.parseBody().catch(() => ({}))) as Record<string, unknown>;
  }
  const data: Record<string, string> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (key.length > 64) continue;
    if (typeof value === 'object' && value !== null) continue;
    if (count++ >= 40) break;
    data[key] = String(value ?? '').slice(0, 5000);
  }
  return data;
}

function safeReturnPath(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}

function redirect(location: string, setCookie?: string): Response {
  const headers: Record<string, string> = { location };
  if (setCookie) headers['set-cookie'] = setCookie;
  return new Response(null, { status: 303, headers });
}

export function createApp(options: AppOptions = {}) {
  const app = new Hono<{ Bindings: Env }>();
  const rawFetch: typeof fetch = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  function fetchImplFor(c: Context, config: ResolvedConfig): typeof fetch {
    if (options.fetchImpl) return options.fetchImpl;
    const binding = (c.env as unknown as Env).HEADLESS_API;
    if (!binding || typeof binding.fetch !== 'function') return (input, init) => globalThis.fetch(input as RequestInfo, init);
    let apiOrigin = '';
    try {
      apiOrigin = new URL(config.apiOrigin).origin;
    } catch {
      apiOrigin = '';
    }
    return (input, init) => {
      try {
        const requestUrl = typeof input === 'string'
          ? new URL(input)
          : input instanceof URL
            ? input
            : new URL(input.url);
        if (apiOrigin && requestUrl.origin === apiOrigin) {
          return binding.fetch(requestUrl.toString(), init as RequestInit);
        }
      } catch {
        // fall back to public fetch for non-API or malformed URLs
      }
      return globalThis.fetch(input as RequestInfo, init);
    };
  }

  function requestHost(c: Context): string | undefined {
    let raw = (c.req.header('host') || '').trim().toLowerCase();
    if (!raw) {
      try {
        raw = new URL(c.req.url).hostname.toLowerCase();
      } catch {
        raw = '';
      }
    }
    if (!raw) return undefined;
    const host = raw.split(':')[0]?.trim();
    if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) return undefined;
    return host;
  }

  function createClient(c: Context, config: ResolvedConfig): HeadlessClient {
    const host = requestHost(c);
    const requestConfig = host ? { ...config, host } : config;
    return new HeadlessClient(requestConfig, fetchImplFor(c, config));
  }

  async function renderLocalized(
    c: Context,
    site: SitePayload,
    locale: string,
    render: (includeTranslationClient: boolean) => string
  ): Promise<string> {
    const active = site.translation?.enabled === true && translationTargetLang(locale) !== 'en';
    if (!active) return render(false);
    const translationEnv = c.env as unknown as TranslationEnv;
    const ssrEnabled = String((c.env as unknown as Env).TRANSLATION_SSR_ENABLED || '').toLowerCase() === 'true';
    if (ssrEnabled && isPageTranslationEnabled(translationEnv)) {
      try {
        const source = render(false);
        const translated = await translateHtmlPage(translationEnv, source, locale);
        if (translated?.html) return translated.html;
      } catch {
        // fall through to client-side translation
      }
    }
    return render(true);
  }

  app.get('/health', (c) => {
    let specVersion = SPEC_VERSION;
    try {
      specVersion = resolveConfig(c.env).specVersion;
    } catch {
      // report default even when env is not complete
    }
    return json(c, {
      status: 'ok',
      framework: FRAMEWORK_NAME,
      version: FRAMEWORK_VERSION,
      specVersion,
      loadingSpec: 'headless-frontend-framework/v1'
    });
  });

  app.get('/hf-client.js', (c) => {
    return new Response(CLIENT_SCRIPT, {
      status: 200,
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'public, max-age=31536000, immutable',
        'x-headless-framework': FRAMEWORK_VERSION
      }
    });
  });

  app.get('/laker-translation.iife.js', (c) => {
    return text(c, LAKER_TRANSLATION_IIFE, 'application/javascript; charset=utf-8', 'public, max-age=31536000, immutable');
  });

  app.get('/hf-translation.js', (c) => {
    return text(c, TRANSLATION_CLIENT_JS, 'application/javascript; charset=utf-8', 'public, max-age=31536000, immutable');
  });

  const serveSvg = (svg: string) => new Response(svg, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-headless-framework': FRAMEWORK_VERSION
    }
  });
  app.get('/e2c-logo.svg', () => serveSvg(E2C_LOGO_SVG));
  app.get('/favicon.svg', () => serveSvg(E2C_FAVICON_SVG));
  app.get('/favicon.ico', () => serveSvg(E2C_FAVICON_SVG));

  app.get('/robots.txt', (c) => {
    try {
      const config = resolveConfig(c.env);
      const origin = originFor(c, config);
      return text(c, buildRobots(origin, config.indexing), 'text/plain; charset=utf-8', CACHE_DATA);
    } catch (error) {
      return text(c, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8', 'no-store');
    }
  });

  app.get('/sitemap.xml', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const supported = supportedLocaleCodes(boot.locales, defaultLocale);
      const origin = originFor(c, config);
      const byLocale = new Map<string, RouteEntry[]>();
      const results = await Promise.all(
        supported.map(async (locale) => {
          try {
            const data = await client.routes(locale);
            return [locale, Array.isArray(data.routes) ? data.routes : []] as const;
          } catch {
            return [locale, [] as RouteEntry[]] as const;
          }
        })
      );
      for (const [locale, routes] of results) byLocale.set(locale, routes);
      const defaultRoutes = byLocale.get(defaultLocale) ?? [];
      return text(c, buildSitemap(origin, boot, defaultRoutes, byLocale), 'application/xml; charset=utf-8', CACHE_DATA);
    } catch (error) {
      return text(c, '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n', 'application/xml; charset=utf-8', 'no-store');
    }
  });

  app.get('/llms.txt', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const routesData = await client.routes(defaultLocale).catch(() => ({ routes: [] as RouteEntry[] }));
      const origin = originFor(c, config);
      const body = buildLlms(boot, routesData.routes ?? [], defaultLocale, origin, new Map());
      return text(c, body, 'text/plain; charset=utf-8', CACHE_DATA);
    } catch {
      return text(c, '# LLMs\n\nSite metadata unavailable.\n', 'text/plain; charset=utf-8', 'no-store');
    }
  });

  app.get('/llms-full.txt', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const routesData = await client.routes(defaultLocale).catch(() => ({ routes: [] as RouteEntry[] }));
      const routes = (routesData.routes ?? []).filter((route) => !route.noIndex).slice(0, config.llmsFullMaxRoutes);
      const origin = originFor(c, config);
      const pageTexts = new Map<string, { title: string; description: string; text: string }>();
      const results = await Promise.all(
        routes.map(async (route) => {
          try {
            const content = await client.content(route.path || '/', defaultLocale);
            const blocks = normalizeBlocks(content.body);
            const lines = extractTextFromBlocks(blocks);
            return [route.path || '/', {
              title: content.title || route.title || route.path || '/',
              description: content.seo?.description || content.description || route.description || '',
              text: lines.join('\n\n')
            }] as const;
          } catch {
            return null;
          }
        })
      );
      for (const entry of results) {
        if (entry) pageTexts.set(entry[0], entry[1]);
      }
      const body = buildLlms(boot, routesData.routes ?? [], defaultLocale, origin, pageTexts);
      return text(c, body, 'text/plain; charset=utf-8', CACHE_DATA);
    } catch {
      return text(c, '# LLMs\n\nSite content unavailable.\n', 'text/plain; charset=utf-8', 'no-store');
    }
  });

  app.get('/app.webmanifest', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const site = await loadSiteSafe(client, '', false);
      const manifest = buildAppManifest(site, originFor(c, config));
      return text(c, JSON.stringify(manifest), 'application/manifest+json; charset=utf-8', CACHE_DATA);
    } catch {
      return json(c, { error: 'manifest unavailable' }, 502, 'no-store');
    }
  });

  app.get('/.well-known/apple-app-site-association', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const site = await loadSiteSafe(client, '', false);
      const data = site.aso?.appleAppSiteAssociation;
      if (!data) return json(c, { error: 'not configured' }, 404, 'no-store');
      return text(c, JSON.stringify(data), 'application/json; charset=utf-8', CACHE_DATA);
    } catch {
      return json(c, { error: 'not available' }, 502, 'no-store');
    }
  });

  app.get('/.well-known/assetlinks.json', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const site = await loadSiteSafe(client, '', false);
      const data = site.aso?.androidAssetLinks;
      if (!Array.isArray(data) || data.length === 0) return json(c, { error: 'not configured' }, 404, 'no-store');
      return text(c, JSON.stringify(data), 'application/json; charset=utf-8', CACHE_DATA);
    } catch {
      return json(c, { error: 'not available' }, 502, 'no-store');
    }
  });

  app.get('/search', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const boot = await loadSiteSafe(client, '', false);
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const supported = supportedLocaleCodes(boot.locales, defaultLocale);
      const url = new URL(c.req.url);
      const detection = detectLocaleFromRequest({
        pathname: '/search',
        searchParams: url.searchParams,
        cookieHeader: c.req.header('cookie'),
        acceptLanguage: c.req.header('accept-language'),
        supported,
        defaultLocale
      });
      const locale = detection.locale;
      const site = locale === defaultLocale ? boot : await loadSiteSafe(client, locale, false).catch(() => boot);
      const query = (url.searchParams.get('q') || '').trim();
      let searchData: SearchResponse = { items: [], total: 0 };
      if (query) {
        try {
          searchData = await client.search(query, locale, Number(url.searchParams.get('page')) || 1);
        } catch {
          searchData = { items: [], total: 0 };
        }
      }
      const origin = originFor(c, config);
      const items = Array.isArray(searchData.items) ? searchData.items : [];
      const resultsHtml = query
        ? `${items.length ? items.map((item) => `<article class="hf-search-result"><h2><a href="${escapeHtml(localizePath(item.url || '#', locale, defaultLocale, supported))}">${escapeHtml(item.title)}</a></h2>${item.excerpt ? `<p>${escapeHtml(item.excerpt)}</p>` : ''}</article>`).join('') : '<p>No results found.</p>'}`
        : '<p>Enter a keyword to search.</p>';
      const formHtml = `<form class="hf-search-form" role="search" method="get" action="${escapeHtml(localizePath('/search', locale, defaultLocale, supported))}"><label class="sr-only" for="hf-q">Search</label><input id="hf-q" type="search" name="q" value="${escapeHtml(query)}" placeholder="Search"><button class="hf-btn" type="submit">Search</button></form>`;
      const doc = await renderLocalized(c, site, locale, (includeTranslationClient) => renderDocument({
        config,
        site,
        content: { title: 'Search', description: query ? `Search results for ${query}` : 'Site search', seo: { noIndex: true } },
        locale,
        path: '/search',
        canonicalPath: '/search',
        origin,
        noIndex: true,
        includeTranslationClient,
        customBodyHtml: `<h1 class="hf-page-title">Search</h1>${formHtml}${resultsHtml}`
      }));
      return html(c, doc, 200, 'no-store');
    } catch (error) {
      const status = error instanceof HeadlessApiError ? error.status : 502;
      return html(c, buildErrorPageHtml(status === 404 ? 404 : 502, 'Search unavailable', 'Could not load search results.'), status === 404 ? 404 : 502, 'no-store');
    }
  });

  app.post('/api/public/analytics/collect', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const fetcher = fetchImplFor(c, config);
      const body = await c.req.text();
      if (body.length > 32768) return json(c, { ok: false, error: 'payload too large' }, 413, 'no-store');
      const headers = new Headers();
      for (const name of [
        'content-type',
        'user-agent',
        'accept-language',
        'sec-ch-ua',
        'sec-ch-ua-full-version-list',
        'sec-ch-ua-mobile',
        'sec-ch-ua-platform',
        'sec-ch-ua-platform-version',
        'sec-fetch-site',
        'sec-fetch-mode',
        'sec-fetch-dest',
        'sec-fetch-user',
        'priority',
        'upgrade-insecure-requests',
        'dnt',
        'sec-gpc',
        'cf-connecting-ip',
        'cf-ipcountry',
        'cf-timezone',
        'cf-region',
        'cf-ipcity',
        'cf-ipasn',
        'x-forwarded-for',
        'referer'
      ]) {
        const value = c.req.header(name);
        if (value) headers.set(name, value);
      }
      const upstream = await fetcher(`${config.apiOrigin}/api/public/analytics/collect`, {
        method: 'POST',
        headers,
        body
      });
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: {
          'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
          'cache-control': 'no-store'
        }
      });
    } catch (error) {
      return json(c, { ok: false, error: error instanceof Error ? error.message : 'analytics proxy failed' }, 502, 'no-store');
    }
  });

  app.post('/api/hff/forms/:key', async (c) => {
    const key = c.req.param('key') || '';
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(key)) return json(c, { ok: false, error: 'invalid form key' }, 400, 'no-store');
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const data = await readCapabilityBody(c);
      const token = readCookie(c.req.header('cookie'), 'hff_auth') || undefined;
      let id = '';
      try {
        const result = await client.post<{ id?: string; submitted?: boolean }>(`/forms/${key}`, data, { authToken: token });
        id = String(result?.id ?? '');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Submission failed';
        if ((c.req.header('accept') || '').includes('application/json')) {
          return json(c, { ok: false, error: message }, 400, 'no-store');
        }
        const ref = safeReturnPath(c.req.header('referer'), '/');
        const sep = ref.includes('?') ? '&' : '?';
        return redirect(`${ref}${sep}hff_notice=error&hff_msg=${encodeURIComponent(message.slice(0, 160))}`);
      }
      if ((c.req.header('accept') || '').includes('application/json')) {
        return json(c, { ok: true, id }, 200, 'no-store');
      }
      const ref = safeReturnPath(c.req.header('referer'), '/');
      const sep = ref.includes('?') ? '&' : '?';
      return redirect(`${ref}${sep}hff_notice=success`);
    } catch {
      return json(c, { ok: false, error: 'form service unavailable' }, 502, 'no-store');
    }
  });

  app.post('/api/hff/auth/:action', async (c) => {
    const action = c.req.param('action');
    if (action !== 'login' && action !== 'logout') return json(c, { ok: false, error: 'unsupported auth action' }, 404, 'no-store');
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const token = readCookie(c.req.header('cookie'), 'hff_auth') || undefined;
      if (action === 'logout') {
        if (token) {
          await client.post('/auth/logout', {}, { authToken: token }).catch(() => undefined);
        }
        return redirect('/', 'hff_auth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
      }
      const body = await readCapabilityBody(c);
      const email = String(body.email || '').trim();
      const password = String(body.password || '');
      if (!email || !password) {
        const ref = safeReturnPath(body.returnTo || c.req.header('referer'), '/login');
        const sep = ref.includes('?') ? '&' : '?';
        return redirect(`${ref}${sep}hff_notice=error&hff_msg=${encodeURIComponent('Email and password are required.')}`);
      }
      let authToken = '';
      try {
        const result = await client.post<{ token?: string }>('/auth/login', { email, password });
        authToken = String(result?.token || '');
        if (!authToken) throw new Error('invalid login response');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Login failed';
        if ((c.req.header('accept') || '').includes('application/json')) {
          return json(c, { ok: false, error: message }, 401, 'no-store');
        }
        const ref = safeReturnPath(body.returnTo || c.req.header('referer'), '/login');
        const sep = ref.includes('?') ? '&' : '?';
        return redirect(`${ref}${sep}hff_notice=error&hff_msg=${encodeURIComponent(message.slice(0, 160))}`);
      }
      const returnTo = safeReturnPath(body.returnTo, '/account');
      return redirect(returnTo, `hff_auth=${encodeURIComponent(authToken)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`);
    } catch {
      return json(c, { ok: false, error: 'auth service unavailable' }, 502, 'no-store');
    }
  });

  app.get('/api/hff/auth/me', async (c) => {
    try {
      const config = resolveConfig(c.env);
      const client = createClient(c, config);
      const token = readCookie(c.req.header('cookie'), 'hff_auth') || undefined;
      if (!token) return json(c, { ok: false, error: 'unauthorized' }, 401, 'no-store');
      const user = await client.get('/auth/me', {}, { authToken: token });
      return json(c, { ok: true, user }, 200, 'no-store');
    } catch (error) {
      const status = error instanceof HeadlessApiError && error.status === 401 ? 401 : 502;
      return json(c, { ok: false, error: 'unauthorized' }, status, 'no-store');
    }
  });

  app.on(['GET', 'POST', 'PUT', 'DELETE'], '/api/hff/commerce/*', async (c) => {
    const rawPath = c.req.path.replace(/^\/api\/hff\/commerce\//, '');
    if (!rawPath || !/^[a-zA-Z0-9/_-]+$/.test(rawPath) || rawPath.includes('..')) {
      return json(c, { ok: false, error: 'invalid commerce path' }, 400, 'no-store');
    }
    try {
      const config = resolveConfig(c.env);
      const token = readCookie(c.req.header('cookie'), 'hff_auth') || '';
      const url = new URL(`${config.apiOrigin}/api/headless/v1/commerce/${rawPath}`);
      url.searchParams.set('site', config.site);
      const requestHostName = requestHost(c);
      if (requestHostName) url.searchParams.set('host', requestHostName);
      for (const [key, value] of new URL(c.req.url).searchParams.entries()) {
        if (!url.searchParams.has(key)) url.searchParams.set(key, value);
      }
      const headers: Record<string, string> = { accept: 'application/json' };
      if (token) headers.authorization = `Bearer ${token}`;
      const method = c.req.method;
      const init: RequestInit = { method, headers };
      if (method !== 'GET' && method !== 'HEAD') {
        const body = await c.req.text();
        if (body) {
          headers['content-type'] = 'application/json';
          init.body = body;
        }
      }
      const res = await rawFetch(url.toString(), init);
      const text = await res.text();
      return new Response(text, {
        status: res.status,
        headers: {
          'content-type': res.headers.get('content-type') || 'application/json; charset=utf-8',
          'cache-control': 'no-store'
        }
      });
    } catch {
      return json(c, { ok: false, error: 'commerce service unavailable' }, 502, 'no-store');
    }
  });

  app.get('/__preview/:type/:slug', async (c) => {
    const type = c.req.param('type');
    const slug = c.req.param('slug');
    if (type !== 'page' && type !== 'post') {
      return html(c, buildErrorPageHtml(400, 'Bad request', 'Invalid preview type'), 400, 'no-store');
    }
    const token = c.req.query('token') || '';
    if (!token) {
      return html(c, buildErrorPageHtml(401, 'Preview unavailable', 'Missing preview token'), 401, 'no-store');
    }
    const config = resolveConfig(c.env);
    const siteParam = (c.req.query('site') || config.site || 'www').trim();
    const previewConfig: ResolvedConfig = { ...config, site: siteParam };
    const fetcher = fetchImplFor(c, previewConfig);
    const language = c.req.query('language') || c.req.query('locale') || '';
    const params = new URLSearchParams({ type, slug, token, site: siteParam });
    if (language) params.set('language', language);
    let preview: { code?: number; msg?: string; data?: ContentResponse } | null = null;
    try {
      const upstream = await fetcher(`${config.apiOrigin}/api/headless/v1/preview?${params.toString()}`, {
        headers: { accept: 'application/json' }
      });
      preview = (await upstream.json().catch(() => null)) as { code?: number; msg?: string; data?: ContentResponse } | null;
      if (!upstream.ok || !preview || (preview.code !== 0 && preview.code !== 200) || !preview.data) {
        return html(c, buildErrorPageHtml(upstream.status === 401 ? 401 : 404, 'Preview unavailable', preview?.msg || 'Preview is not available.'), upstream.status === 401 ? 401 : 404, 'no-store');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Preview backend unavailable';
      return html(c, buildErrorPageHtml(502, 'Preview unavailable', message), 502, 'no-store');
    }
    const content = preview.data;
    const client = createClient(c, previewConfig);
    const locale = normalizeLocaleTag(content.locale || language || 'en') || 'en';
    let site: SitePayload;
    try {
      site = await loadSiteSafe(client, locale, true);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load site';
      return html(c, buildErrorPageHtml(502, 'Preview unavailable', message), 502, 'no-store');
    }
    const path = content.path || `/${slug}`;
    const origin = originFor(c, config);
    const doc = renderDocument({
      config,
      site: { ...site, ...(c.req.query('embed') === '1' ? {} : {}) } as SitePayload,
      content,
      locale,
      path,
      canonicalPath: localePathFor(path, locale, site),
      origin,
      noIndex: true,
      includeTranslationClient: false
    });
    return html(c, doc, 200, 'no-store');
  });

  app.on(['GET', 'HEAD'], '*', async (c) => {
    let config: ResolvedConfig | null = null;
    let client: HeadlessClient | null = null;
    let site: SitePayload | null = null;
    let locale = 'en';
    let requestPath = '/';
    let cacheRequest: Request | null = null;
    let pageCache: Cache | null = null;
    try {
      config = resolveConfig(c.env);
      cacheRequest = pageCacheKey(c);
      pageCache = cacheRequest ? defaultPageCache() : null;
      if (cacheRequest && pageCache) {
        try {
          const cached = await pageCache.match(cacheRequest);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('x-hff-edge-cache', 'HIT');
            headers.set('cache-control', CACHE_DOCUMENT);
            return new Response(cached.body, { status: cached.status, headers });
          }
        } catch {
          // ignore cache lookup failures
        }
      }
      client = createClient(c, config);
      const bypassCache = c.req.header('x-hff-no-cache') === '1';
      const url = new URL(c.req.url);
      requestPath = url.pathname || '/';
      if (requestPath.startsWith('/.well-known/')) {
        return html(c, buildErrorPageHtml(404, 'Not found', 'The requested resource was not found.'), 404, 'no-store');
      }
      const localeSegment = /^\/([a-zA-Z]{2}(?:-[a-zA-Z]{2})?)(?:\/|$)/.exec(requestPath)?.[1];
      const speculativeLocale = localeSegment && localeSegment.toLowerCase() !== 'en' ? localeSegment : '';
      const bootPromise = loadSiteSafe(client, '', bypassCache);
      const speculativeSitePromise = speculativeLocale
        ? loadSiteSafe(client, speculativeLocale, bypassCache).catch(() => null)
        : null;
      const boot = await bootPromise;
      const defaultLocale = normalizeLocaleTag(boot.defaultLocale || 'en');
      const supported = supportedLocaleCodes(boot.locales, defaultLocale);
      const detection = detectLocaleFromRequest({
        pathname: requestPath,
        searchParams: url.searchParams,
        cookieHeader: c.req.header('cookie'),
        acceptLanguage: c.req.header('accept-language'),
        supported,
        defaultLocale
      });
      locale = detection.locale;
      requestPath = normalizePath(detection.path || '/');
      const useSpeculative = Boolean(
        speculativeSitePromise && speculativeLocale && normalizeLocaleTag(speculativeLocale) === locale && locale !== defaultLocale
      );
      const localeSitePromise: Promise<SitePayload> =
        locale === defaultLocale
          ? Promise.resolve(boot)
          : useSpeculative
            ? (speculativeSitePromise as Promise<SitePayload | null>).then(
                (value) => value || loadSiteSafe(client as HeadlessClient, locale, bypassCache).catch(() => boot)
              )
            : loadSiteSafe(client, locale, bypassCache).catch(() => boot);
      const origin = originFor(c, config);
      const preliminaryAuthToken =
        readCookie(c.req.header('cookie'), boot.capabilities?.auth?.cookieName || 'hff_auth') || undefined;
      const contentQuery: Record<string, string> = {};
      for (const key of ['brand', 'category', 'keyword']) {
        const value = (c.req.query(key) || '').trim();
        if (value) contentQuery[key] = value.slice(0, 100);
      }
      const pageParam = (c.req.query('page') || '').trim();
      if (/^\d{1,5}$/.test(pageParam) && Number(pageParam) >= 1 && Number(pageParam) <= 10000) contentQuery.page = pageParam;
      const [siteSettled, routesResult, contentResult] = await Promise.allSettled([
        localeSitePromise,
        client.routes(locale, bypassCache),
        client.content(requestPath, locale, bypassCache, preliminaryAuthToken, contentQuery)
      ]);
      site = siteSettled.status === 'fulfilled' && siteSettled.value ? siteSettled.value : boot;
      const externalLoginPathRaw = String(site.capabilities?.auth?.loginPath || '');
      const externalLoginPath = /^(https?:)?\/\//i.test(externalLoginPathRaw) ? externalLoginPathRaw : '';
      if (externalLoginPath && requestPath === '/login') return redirect(externalLoginPath);
      const authCookieName = site.capabilities?.auth?.cookieName || 'hff_auth';
      const authToken = readCookie(c.req.header('cookie'), authCookieName) || undefined;
      const logoutPath = normalizePath(site.capabilities?.auth?.logoutPath || '/logout');
      const defaultLocaleCode = normalizeLocaleTag(site.defaultLocale || 'en');
      const supportedLocales = supportedLocaleCodes(site.locales, defaultLocaleCode);
      if (authToken && requestPath === logoutPath) {
        await client.post('/auth/logout', {}, { authToken }).catch(() => undefined);
        return redirect(
          localizePath('/', locale, defaultLocaleCode, supportedLocales),
          `${authCookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
        );
      }

      if (contentResult.status === 'rejected') {
        const error = contentResult.reason;
        if (error instanceof HeadlessApiError && error.status === 401) {
          if (externalLoginPath) return redirect(externalLoginPath);
          const loginPath = site.capabilities?.auth?.loginPath || '/login';
          const localizedLogin = localizePath(normalizePath(loginPath), locale, defaultLocaleCode, supportedLocales);
          const returnTo = localePathFor(requestPath, locale, site);
          return redirect(`${localizedLogin}?returnTo=${encodeURIComponent(returnTo)}`);
        }
        const status = error instanceof HeadlessApiError && error.status === 404 ? 404 : 502;
        if (status === 404) {
          return renderErrorDocument(c, client, config, site, locale, requestPath, 404, 'Page not found', 'The requested page could not be found.', true);
        }
        return renderErrorDocument(c, client, config, site, locale, requestPath, 502, 'Service unavailable', 'The headless backend is temporarily unavailable.', true);
      }

      const content = contentResult.value;
      const route: RouteEntry | undefined =
        routesResult.status === 'fulfilled' && Array.isArray(routesResult.value.routes)
          ? routesResult.value.routes.find((item) => normalizePath(item.path || '/') === requestPath)
          : undefined;
      if (!content || typeof content !== 'object') {
        return renderErrorDocument(c, client, config, site, locale, requestPath, 404, 'Page not found', 'The requested page could not be found.', true);
      }
      const canonicalPath = content.seo?.canonical || localePathFor(content.path || requestPath, locale, site);
      const noIndex = Boolean(content.seo?.noIndex || route?.noIndex || !config.indexing);
      const noticeParam = c.req.query('hff_notice');
      const notice = noticeParam
        ? {
            text:
              noticeParam === 'success'
                ? 'Thank you. Your submission was received.'
                : String(c.req.query('hff_msg') || 'Something went wrong. Please try again.').slice(0, 200),
            error: noticeParam !== 'success'
          }
        : undefined;
      const doc = await renderLocalized(c, site, locale, (includeTranslationClient) => renderDocument({
        config: config as ResolvedConfig,
        site: site as SitePayload,
        content,
        route,
        locale,
        path: requestPath,
        canonicalPath,
        origin,
        noIndex,
        includeTranslationClient,
        notice
      }));
      const cacheControl = noIndex ? 'no-store' : CACHE_DOCUMENT;
      const response = html(c, doc, 200, cacheControl);
      if (!noIndex && cacheRequest && pageCache) {
        try {
          const storeCopy = new Response(doc, { status: 200, headers: new Headers(response.headers) });
          storeCopy.headers.set('cache-control', `public, max-age=${CACHE_EDGE_TTL}, stale-while-revalidate=600`);
          storeCopy.headers.delete('x-hff-edge-cache');
          const putPromise = pageCache.put(cacheRequest, storeCopy).catch(() => undefined);
          try {
            c.executionCtx.waitUntil(putPromise);
          } catch {
            void putPromise;
          }
          response.headers.set('x-hff-edge-cache', 'MISS');
        } catch {
          // ignore cache write failures
        }
      }
      return response;
    } catch (error) {
      const status = error instanceof HeadlessApiError ? (error.status === 404 ? 404 : 502) : 502;
      try {
        if (client && config) {
          const safeSite = site ?? (await loadSiteSafe(client, locale, false).catch(() => null));
          if (safeSite) {
            return await renderErrorDocument(
              c,
              client,
              config,
              safeSite,
              locale,
              requestPath,
              status === 404 ? 404 : 502,
              status === 404 ? 'Page not found' : 'Service unavailable',
              status === 404 ? 'The requested page could not be found.' : 'The headless backend is temporarily unavailable.',
              true
            );
          }
        }
      } catch {
        // fall through to static error page
      }
      const message = error instanceof Error ? error.message : 'Unexpected error';
      return html(c, buildErrorPageHtml(status === 404 ? 404 : 502, status === 404 ? 'Not found' : 'Service unavailable', message), status === 404 ? 404 : 502, 'no-store');
    }
  });

  return app;
}
