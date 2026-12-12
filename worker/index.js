import {
  ensureTables,
  handleAgree,
  handleConfirmCn,
  handleDestroyToken,
  handleReportFingerprint,
  handleWpb0525sTestMeta,
  isSessionAuthorized,
} from "./api.js";
import { WEBHID_GATE_SCRIPT, renderConsentPage, renderErrorPage } from "./consentPage.js";
import { signHmac } from "./crypto.js";

const STATIC_INDEX_KEY = "eco--usb-device-web/static/index.html";
const TEST_PACK_KEY = "eco--usb-device-web/static/0525s-test-pack.js";
const INDEX_CACHE_TTL_MS = 60_000;
const PACK_CACHE_TTL_MS = 30_000;
const MAX_MEM_ASSET_BYTES = 512 * 1024;

const indexHtmlCache = new Map();
const packMemoryCache = new Map();
const immutableAssetMemoryCache = new Map();

const MIME_MAP = {
  js: "application/javascript; charset=utf-8",
  mjs: "application/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  map: "application/json; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  html: "text/html; charset=utf-8",
};

const ALLOWED_PAGE_ROUTES = new Set([
  "/",
  "/models",
  "/supportqi2",
  "/exception-guide",
  "/0525s-test",
  "/0525s-test/",
]);

function applySecurityHeaders(headers, nonce = null, upgradeInsecure = true) {
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (nonce) {
    headers.set(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none';${upgradeInsecure ? ' upgrade-insecure-requests;' : ''}`,
    );
  }
  return headers;
}

export function injectGateAndNonce(html, scriptNonce) {
  const withNonce = html.replace(/<script\b(?![^>]*\bnonce=)/gi, `<script nonce="${scriptNonce}"`);
  const gateTag = `<script nonce="${scriptNonce}">${WEBHID_GATE_SCRIPT}</script>`;
  if (/<\/head>/i.test(withNonce)) return withNonce.replace(/<\/head>/i, `${gateTag}</head>`);
  return `${gateTag}${withNonce}`;
}

export function extractPreloadLinks(html) {
  const links = [];
  for (const m of html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\/eco--usb-device-web\/static\/[^"']+)["']/gi)) {
    links.push(`<${m[1]}>; rel=preload; as=style`);
  }
  for (const m of html.matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["'](\/eco--usb-device-web\/static\/[^"']+)["']/gi)) {
    links.push(`<${m[1]}>; rel=modulepreload`);
  }
  return links;
}

function extractConsentPrefetchTags(html) {
  if (!html) return "";
  const tags = [];
  for (const m of html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\/eco--usb-device-web\/static\/[^"']+)["']/gi)) {
    tags.push(`<link rel="prefetch" href="${m[1]}" as="style" />`);
  }
  for (const m of html.matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["'](\/eco--usb-device-web\/static\/[^"']+)["']/gi)) {
    tags.push(`<link rel="prefetch" href="${m[1]}" as="script" />`);
  }
  for (const m of html.matchAll(/<link\b[^>]*rel=["']modulepreload["'][^>]*href=["'](\/eco--usb-device-web\/static\/[^"']+)["']/gi)) {
    tags.push(`<link rel="prefetch" href="${m[1]}" as="script" />`);
  }
  tags.push('<link rel="prefetch" href="/0525s-test-pack.js" as="script" />');
  return tags.join("");
}

async function loadBuiltAppHtml(url, env) {
  const source = env.XIAOMI_MIRROR || env.ASSETS || null;
  const cached = indexHtmlCache.get(STATIC_INDEX_KEY);
  if (cached && cached.source === source && Date.now() - cached.at < INDEX_CACHE_TTL_MS) {
    return cached.html;
  }
  let html = null;
  if (env.XIAOMI_MIRROR) {
    const obj = await env.XIAOMI_MIRROR.get(STATIC_INDEX_KEY);
    if (obj) html = typeof obj.text === "function" ? await obj.text() : await new Response(obj.body).text();
  }
  if (!html && env.ASSETS && typeof env.ASSETS.fetch === "function") {
    const res = await env.ASSETS.fetch(new URL(`/${STATIC_INDEX_KEY}`, url));
    if (res.ok) html = await res.text();
  }
  if (html) indexHtmlCache.set(STATIC_INDEX_KEY, { html, at: Date.now(), source });
  return html;
}

function getEdgeCache(env) {
  if (env.__EDGE_CACHE) return env.__EDGE_CACHE;
  if (typeof caches !== "undefined" && caches.default) return caches.default;
  return null;
}

async function serveTestPackJs(request, url, env) {
  const noCacheHeaders = applySecurityHeaders(
    new Headers({
      "content-type": MIME_MAP.js,
      "cache-control": "no-cache, must-revalidate",
      vary: "Accept-Encoding",
    }),
  );

  const source = env.XIAOMI_MIRROR || env.ASSETS || null;
  const mem = packMemoryCache.get(TEST_PACK_KEY);
  if (mem && mem.source === source && Date.now() - mem.at < PACK_CACHE_TTL_MS) {
    if (mem.etag) {
      noCacheHeaders.set("etag", mem.etag);
      if (request.headers.get("if-none-match") === mem.etag) {
        return new Response(null, { status: 304, headers: noCacheHeaders });
      }
    }
    return new Response(request.method === "HEAD" ? null : mem.bytes, {
      status: 200,
      headers: noCacheHeaders,
    });
  }

  if (env.XIAOMI_MIRROR) {
    const obj =
      (await env.XIAOMI_MIRROR.get(TEST_PACK_KEY)) ||
      (await env.XIAOMI_MIRROR.get("0525s-test-pack.js"));
    if (obj) {
      const etag = obj.httpEtag || (obj.etag ? `"${obj.etag}"` : undefined);
      const bytes = new Uint8Array(await new Response(obj.body).arrayBuffer());
      packMemoryCache.set(TEST_PACK_KEY, { source, at: Date.now(), etag, bytes });
      if (etag) {
        noCacheHeaders.set("etag", etag);
        if (request.headers.get("if-none-match") === etag) {
          return new Response(null, { status: 304, headers: noCacheHeaders });
        }
      }
      return new Response(request.method === "HEAD" ? null : bytes, {
        status: 200,
        headers: noCacheHeaders,
      });
    }
  }

  if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
    const candidates = [new URL(`/${TEST_PACK_KEY}`, url), new URL("/0525s-test-pack.js", url)];
    for (const candidate of candidates) {
      const assetRes = await env.ASSETS.fetch(new Request(candidate, { method: request.method }));
      if (assetRes.ok) {
        return new Response(request.method === "HEAD" ? null : assetRes.body, {
          status: 200,
          headers: noCacheHeaders,
        });
      }
    }
  }

  return new Response("Not Found", { status: 404, headers: applySecurityHeaders(new Headers()) });
}

async function serveStaticAsset(request, url, env, ctx) {
  if (url.pathname.endsWith(".html")) {
    return new Response("Not Found", { status: 404, headers: applySecurityHeaders(new Headers()) });
  }
  if (url.pathname === `/${TEST_PACK_KEY}`) {
    return serveTestPackJs(request, url, env);
  }

  const edgeCache = getEdgeCache(env);
  const cacheKey = new Request(url.toString(), { method: "GET" });
  if (edgeCache && (request.method === "GET" || request.method === "HEAD")) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      const etag = cached.headers.get("etag");
      if (etag && request.headers.get("if-none-match") === etag) {
        return new Response(null, { status: 304, headers: applySecurityHeaders(new Headers({ etag, "cache-control": "public, max-age=31536000, immutable" })) });
      }
      return cached;
    }
  }

  const memEntry = immutableAssetMemoryCache.get(url.pathname);
  if (memEntry && memEntry.source === env.XIAOMI_MIRROR && (request.method === "GET" || request.method === "HEAD")) {
    if (request.headers.get("if-none-match") === memEntry.etag) {
      return new Response(null, {
        status: 304,
        headers: applySecurityHeaders(new Headers({ etag: memEntry.etag, "cache-control": "public, max-age=31536000, immutable" })),
      });
    }
    const h = new Headers({
      "cache-control": "public, max-age=31536000, immutable",
      etag: memEntry.etag,
      vary: "Accept-Encoding",
    });
    if (memEntry.contentType) h.set("content-type", memEntry.contentType);
    return new Response(request.method === "HEAD" ? null : memEntry.bytes, {
      status: 200,
      headers: applySecurityHeaders(h),
    });
  }

  if (env.XIAOMI_MIRROR) {
    const obj = await env.XIAOMI_MIRROR.get(url.pathname.slice(1));
    if (obj) {
      const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
      const etag = obj.httpEtag || (obj.etag ? `"${obj.etag}"` : `"${url.pathname}"`);
      if (request.headers.get("if-none-match") === etag) {
        return new Response(null, {
          status: 304,
          headers: applySecurityHeaders(new Headers({ etag, "cache-control": "public, max-age=31536000, immutable" })),
        });
      }
      const contentType = ext && MIME_MAP[ext] ? MIME_MAP[ext] : "";
      const bytes = new Uint8Array(await new Response(obj.body).arrayBuffer());
      if (bytes.byteLength <= MAX_MEM_ASSET_BYTES) {
        if (immutableAssetMemoryCache.size >= 32) immutableAssetMemoryCache.clear();
        immutableAssetMemoryCache.set(url.pathname, {
          source: env.XIAOMI_MIRROR,
          etag,
          contentType,
          bytes,
        });
      }
      const h = new Headers({
        "cache-control": "public, max-age=31536000, immutable",
        etag,
        vary: "Accept-Encoding",
      });
      if (contentType) h.set("content-type", contentType);
      const resp = new Response(request.method === "HEAD" ? null : bytes, {
        status: 200,
        headers: applySecurityHeaders(h),
      });
      if (edgeCache && request.method === "GET") {
        const putTask = edgeCache.put(cacheKey, resp.clone());
        if (ctx?.waitUntil) ctx.waitUntil(putTask);
        else await putTask;
      }
      return resp;
    }
  }

  if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.ok) {
      const h = applySecurityHeaders(new Headers(assetRes.headers));
      h.set("cache-control", "public, max-age=31536000, immutable");
      return new Response(assetRes.body, { status: assetRes.status, headers: h });
    }
  }

  return new Response("Not Found", { status: 404, headers: applySecurityHeaders(new Headers()) });
}

export default {
  async fetch(request, env = {}, ctx = null) {
    const url = new URL(request.url);
    const isLocalHost = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    const fwdProto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
    if (!isLocalHost && (url.protocol === "http:" || fwdProto === "http")) {
      const status = request.method === "GET" || request.method === "HEAD" ? 301 : 308;
      return new Response(null, {
        status,
        headers: applySecurityHeaders(new Headers({ Location: `https://${url.host}${url.pathname}${url.search}` }), null, true),
      });
    }

    const scriptNonce = crypto.randomUUID().replace(/-/g, "");
    const authSecret = env.SECRET_KEY || "dev-secret-change-in-production";
    const agreeSecret = env.AGREE_SECRET_KEY || "dev-agree-secret-change-in-production";
    const isCN = request.cf?.country === "CN";
    const jsonHeaders = applySecurityHeaders(new Headers({
      "content-type": "application/json;charset=UTF-8",
      "cache-control": "no-store",
    }));

    if (env.DB) {
      const initTask = ensureTables(env);
      if (ctx?.waitUntil) ctx.waitUntil(initTask);
      else await initTask;
    }

    if (url.pathname === "/0525s-test-pack.js") {
      return serveTestPackJs(request, url, env);
    }

    if (url.pathname === "/eco--usb-device-web/static/xiaomi.svg") {
      const h = applySecurityHeaders(new Headers({
        "content-type": "image/svg+xml",
        "cache-control": "public, max-age=86400",
        "lbs-info": request.cf?.country || "Unknown",
      }));
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>', { headers: h });
    }

    if (url.pathname.startsWith("/eco--usb-device-web/")) {
      return serveStaticAsset(request, url, env, ctx);
    }

    if (url.searchParams.get("reject") === "1") {
      return new Response("404 Not Found", { status: 404, headers: applySecurityHeaders(new Headers()) });
    }

    if (request.method === "POST" && url.pathname === "/api/destroy-token") {
      return handleDestroyToken(request, env, authSecret, applySecurityHeaders(new Headers({ "cache-control": "no-store" })));
    }
    if (request.method === "GET" && url.pathname === "/api/0525s-test/meta") {
      return handleWpb0525sTestMeta(env, jsonHeaders);
    }
    if (request.method === "POST" && url.pathname === "/api/report-fingerprint") {
      return handleReportFingerprint(request, authSecret, isCN, jsonHeaders);
    }
    if (request.method === "POST" && url.pathname === "/api/confirm-cn") {
      return handleConfirmCn(env, authSecret, jsonHeaders);
    }
    if (request.method === "POST" && url.pathname === "/api/agree") {
      const minWait = Number.isFinite(env.__TEST_MIN_WAIT_MS) ? env.__TEST_MIN_WAIT_MS : 9500;
      return handleAgree(request, env, authSecret, agreeSecret, jsonHeaders, minWait);
    }

    if (!ALLOWED_PAGE_ROUTES.has(url.pathname)) {
      return new Response("404 Not Found", { status: 404, headers: applySecurityHeaders(new Headers()) });
    }

    if (url.searchParams.get("error") === "1") {
      const h = applySecurityHeaders(new Headers({
        "content-type": "text/html;charset=UTF-8",
        "cache-control": "no-store",
      }), scriptNonce);
      for (const name of ["m_sid", "m_agree", "c_t", "ch_t", "ch_s", "pt_m"]) {
        h.append("Set-Cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`);
      }
      return new Response(renderErrorPage({ pathname: url.pathname, scriptNonce }), { status: 403, headers: h });
    }

    const devMode = env.MIRROR_DEV_MODE === "1";
    const { authorized } = devMode
      ? { authorized: true }
      : await isSessionAuthorized(request, env, authSecret, agreeSecret);

    if (!authorized) {
      const previewHtml = await loadBuiltAppHtml(url, env).catch(() => null);
      const csrfToken = crypto.randomUUID().replace(/-/g, "");
      const challenge = crypto.randomUUID().replace(/-/g, "");
      const pageToken = crypto.randomUUID().replace(/-/g, "");
      const sig = await signHmac(challenge, authSecret);
      const uniqueId = crypto.randomUUID();
      const prefetchTags = extractConsentPrefetchTags(previewHtml);

      const h = applySecurityHeaders(new Headers({
        "content-type": "text/html;charset=UTF-8",
        "cache-control": "no-store",
      }), scriptNonce);
      h.append("Set-Cookie", `c_t=${csrfToken}; Path=/; HttpOnly; SameSite=Lax; Secure`);
      h.append("Set-Cookie", `ch_t=${challenge}; Path=/; HttpOnly; SameSite=Lax; Secure`);
      h.append("Set-Cookie", `ch_s=${sig}; Path=/; HttpOnly; SameSite=Lax; Secure`);
      h.append("Set-Cookie", `pt_m=${pageToken}; Path=/; HttpOnly; SameSite=Lax; Secure`);
      return new Response(
        renderConsentPage({ scriptNonce, csrfToken, challenge, challengeSig: sig, pageToken, uniqueId, isCN, prefetchTags }),
        { status: 200, headers: h },
      );
    }

    const h = applySecurityHeaders(new Headers({
      "content-type": "text/html;charset=UTF-8",
      "cache-control": "private, no-store",
    }), scriptNonce);
    const builtHtml = await loadBuiltAppHtml(url, env);
    if (builtHtml) {
      const preloadLinks = extractPreloadLinks(builtHtml);
      if (preloadLinks.length) h.set("Link", preloadLinks.join(", "));
      return new Response(injectGateAndNonce(builtHtml, scriptNonce), { status: 200, headers: h });
    }

    if (devMode) {
      const devHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>小米移动电源详情</title><script defer src="/0525s-test-pack.js" data-wpb0525s-pack="1"></script></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>`;
      return new Response(injectGateAndNonce(devHtml, scriptNonce), { status: 200, headers: h });
    }

    return new Response(
      `Frontend build not found in R2 (${STATIC_INDEX_KEY}).`,
      { status: 503, headers: applySecurityHeaders(new Headers({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" })) },
    );
  },
};
