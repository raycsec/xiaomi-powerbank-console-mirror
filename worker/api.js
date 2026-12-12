import { createSignedToken, sha256Hex, signHmac, verifySignedToken } from "./crypto.js";

const usedJtiMemory = new Set();
const cnTokenMemory = new Set();
const authSessionMemory = new Map();
const AUTH_CACHE_TTL_MS = 30_000;
let tablesInitialized = false;

export const WORKER_MAIN_0525S_PROTOCOL_VERSION = "0525s-proto-2026.12.12-v44";

export function parseCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

export async function ensureTables(env) {
  if (!env.DB || tablesInitialized) return;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS auth_sessions (token TEXT PRIMARY KEY, created_at INTEGER)").run();
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS used_tokens (jti TEXT PRIMARY KEY, used_at INTEGER)").run();
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS cn_tokens (token TEXT PRIMARY KEY, created_at INTEGER)").run();
    tablesInitialized = true;
  } catch {}
}

export async function isSessionAuthorized(request, env, authSecret, agreeSecret) {
  const cookie = request.headers.get("cookie") || "";
  const sid = parseCookie(cookie, "m_sid");
  const agree = parseCookie(cookie, "m_agree");
  if (!sid || !agree) return { authorized: false, payload: null };

  const [authPayload, agreePayload] = await Promise.all([
    verifySignedToken(sid, authSecret),
    verifySignedToken(agree, agreeSecret),
  ]);
  if (
    !authPayload ||
    !agreePayload ||
    authPayload.vid !== agreePayload.vid ||
    Date.now() > agreePayload.exp
  ) {
    return { authorized: false, payload: null };
  }

  if (env.DB) {
    const cached = authSessionMemory.get(authPayload.vid);
    if (cached && cached.db === env.DB && Date.now() - cached.at < AUTH_CACHE_TTL_MS) {
      return { authorized: true, payload: authPayload };
    }
    try {
      const rows = await env.DB.prepare("SELECT token FROM auth_sessions WHERE token IN (?1, ?2)")
        .bind(`AUTH_${authPayload.vid}`, `AGREE_${authPayload.vid}`)
        .all();
      if (!rows?.results || rows.results.length !== 2) {
        authSessionMemory.delete(authPayload.vid);
        return { authorized: false, payload: null };
      }
      if (authSessionMemory.size > 512) authSessionMemory.clear();
      authSessionMemory.set(authPayload.vid, { db: env.DB, at: Date.now() });
    } catch {}
  }
  return { authorized: true, payload: authPayload };
}

export async function handleDestroyToken(request, env, authSecret, headers) {
  const sid = parseCookie(request.headers.get("cookie") || "", "m_sid");
  if (sid) {
    const payload = await verifySignedToken(sid, authSecret);
    if (payload?.vid) {
      authSessionMemory.delete(payload.vid);
      if (env.DB) {
        await env.DB.prepare("DELETE FROM auth_sessions WHERE token IN (?1, ?2)")
          .bind(`AUTH_${payload.vid}`, `AGREE_${payload.vid}`)
          .run()
          .catch(() => {});
      }
    }
  }
  return new Response("OK", { status: 200, headers });
}

export async function handleConfirmCn(env, authSecret, headers) {
  const now = Date.now();
  const actionToken = await createSignedToken({ jti: crypto.randomUUID(), type: "CN_CONFIRM" }, authSecret);
  if (env.DB) {
    await env.DB.prepare("INSERT INTO cn_tokens (token, created_at) VALUES (?1, ?2)").bind(actionToken, now).run();
  } else {
    cnTokenMemory.add(actionToken);
  }
  return Response.json({ action_token: actionToken }, { headers });
}

export function handleWpb0525sTestMeta(env, headers) {
  return Response.json(
    {
      ok: true,
      mergedWorker: true,
      testSitePath: "/0525s-test",
      packUrl: "/0525s-test-pack.js",
      mainProtocolVersion: env.MAIN_0525S_PROTOCOL_VERSION || WORKER_MAIN_0525S_PROTOCOL_VERSION,
      serverTime: new Date().toISOString(),
    },
    { headers },
  );
}

export async function handleReportFingerprint(request, authSecret, isCN, headers) {
  const data = await request.json();
  const cookie = request.headers.get("cookie") || "";
  const csrfCookie = parseCookie(cookie, "c_t");
  const challenge = parseCookie(cookie, "ch_t");
  const challengeSig = parseCookie(cookie, "ch_s");
  const pageToken = parseCookie(cookie, "pt_m");
  const csrfHeader = request.headers.get("X-CSRF-Token");
  const integrityHeader = request.headers.get("X-Page-Integrity");

  if (!csrfHeader || csrfHeader !== csrfCookie || !challenge || !challengeSig || !pageToken || !integrityHeader) {
    return new Response("Forbidden", { status: 403, headers });
  }
  if ((await signHmac(challenge, authSecret)) !== challengeSig) {
    return new Response("Forbidden", { status: 403, headers });
  }
  const expectedPow = await sha256Hex(`${challenge}${data.nonce}${challengeSig}`);
  if (!expectedPow.startsWith("0000") || data.sig !== expectedPow) {
    return new Response("PoW Failed", { status: 403, headers });
  }
  const expectedIntegrity = await sha256Hex(`${challenge}${pageToken}HTMLBodyElement${challengeSig}`);
  if (expectedIntegrity !== integrityHeader) {
    return new Response("Integrity Compromised", { status: 403, headers });
  }
  if (request.cf?.botManagement && request.cf.botManagement.score < 30) {
    return new Response("Bot Detected by CF", { status: 403, headers });
  }

  const now = Date.now();
  const ott = await createSignedToken(
    { vid: data.visitId || crypto.randomUUID(), jti: crypto.randomUUID(), type: "OTT", isCN, iat: now, exp: now + 180000 },
    authSecret,
  );
  return Response.json({ ott }, { headers });
}

export async function handleAgree(request, env, authSecret, agreeSecret, headers, minWaitMs = 9500) {
  const { ott, action_token: actionToken } = await request.json();
  if (!ott) return new Response("Missing OTT", { status: 403, headers });
  const payload = await verifySignedToken(ott, authSecret);
  const now = Date.now();
  if (!payload || payload.type !== "OTT" || now > payload.exp) {
    return new Response("Invalid OTT", { status: 403, headers });
  }
  if (now - payload.iat < minWaitMs) {
    return new Response("Too Fast", { status: 403, headers });
  }

  if (payload.isCN) {
    if (!actionToken) return new Response("Requires Action Token", { status: 403, headers });
    if (env.DB) {
      const row = await env.DB.prepare("SELECT token FROM cn_tokens WHERE token = ?1").bind(actionToken).first();
      if (!row) return new Response("Invalid CN Confirmation", { status: 403, headers });
      await env.DB.prepare("DELETE FROM cn_tokens WHERE token = ?1").bind(actionToken).run();
    } else if (!cnTokenMemory.delete(actionToken)) {
      return new Response("Invalid CN Confirmation", { status: 403, headers });
    }
    const actionPayload = await verifySignedToken(actionToken, authSecret);
    if (!actionPayload || actionPayload.type !== "CN_CONFIRM") {
      return new Response("Invalid CN Confirmation", { status: 403, headers });
    }
  }

  if (env.DB) {
    try {
      await env.DB.prepare("INSERT INTO used_tokens (jti, used_at) VALUES (?1, ?2)").bind(payload.jti, now).run();
    } catch {
      return new Response("Token Already Used", { status: 403, headers });
    }
  } else {
    if (usedJtiMemory.has(payload.jti)) {
      return new Response("Token Already Used", { status: 403, headers });
    }
    usedJtiMemory.add(payload.jti);
  }

  const sidToken = await createSignedToken({ vid: payload.vid, exp: now + 7200000 }, authSecret);
  const agreeToken = await createSignedToken({ vid: payload.vid, exp: now + 7200000 }, agreeSecret);
  if (env.DB) {
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO auth_sessions (token, created_at) VALUES (?1, ?2)").bind(`AUTH_${payload.vid}`, now),
      env.DB.prepare("INSERT OR REPLACE INTO auth_sessions (token, created_at) VALUES (?1, ?2)").bind(`AGREE_${payload.vid}`, now),
    ]);
    authSessionMemory.set(payload.vid, { db: env.DB, at: now });
  }
  const respHeaders = new Headers(headers);
  respHeaders.append("Set-Cookie", `m_sid=${sidToken}; Path=/; HttpOnly; SameSite=Lax; Secure`);
  respHeaders.append("Set-Cookie", `m_agree=${agreeToken}; Path=/; HttpOnly; SameSite=Lax; Secure`);
  return new Response("OK", { status: 200, headers: respHeaders });
}
