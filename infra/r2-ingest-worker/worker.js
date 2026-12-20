/**
 * FlopPulse R2 Ingest & Read-Only Signed Offer Mirror Worker
 *
 * Security invariants:
 * - Bound ONLY to R2 bucket `floppulse-data` (no Zone/DNS/Account write privileges).
 * - `PUT` requires constant-time Bearer token matching encrypted Worker secret `INGEST_TOKEN`.
 * - Strictly allowlists `.json` telemetry keys; blocks HTML/JS/SVG/arbitrary paths.
 * - Enforces atomic manifest cutover: refuses `manifest.json` unless referenced snapshot/routes/catalog objects exist in R2.
 * - `GET /api/session-offers` is strictly read-only, accepts NO user-supplied URLs, queries only collector-vetted
 *   `offers.json` entries, bounds all streaming reads (`64 KiB` live offer cap, `2 MiB` R2 feed cap), and returns
 *   `@flop-labs/sdk` `offerFromRow`-compatible signed spot offers (which the client CLI re-verifies with sr25519 + on-chain nonce).
 */

const MAX_PUT_BYTES = 5 * 1024 * 1024;
const MAX_OFFERS_FEED_BYTES = 2 * 1024 * 1024;
const MAX_LIVE_OFFER_BYTES = 64 * 1024;
const LIVE_OFFER_TIMEOUT_MS = 3500;

const ALLOWED_KEY_RE =
  /^(?:(manifest|snapshot|catalog|routes|health|offers|upstream)\.json|snapshots\/[0-9]{8}T[0-9]{6}Z-[0-9a-f]{8}\/(snapshot|catalog|routes|health|offers)\.json)$/;
const SS58_RE = /^[1-9A-HJ-NP-Za-km-z]{45,50}$/;
const HEX32_RE = /^(?:0x)?[0-9a-fA-F]{64}$/;
const HEX64_SIG_RE = /^0x[0-9a-f]{128}$/;
const UNSIGNED_INT_RE = /^\d{1,39}$/;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Max-Age": "86400",
};

const textEncoder = new TextEncoder();

async function constantTimeBearerMatch(headerValue, expectedToken) {
  if (typeof headerValue !== "string" || typeof expectedToken !== "string" || !expectedToken) {
    return false;
  }
  if (!headerValue.startsWith("Bearer ")) {
    return false;
  }
  const provided = headerValue.slice(7).trim();
  if (!provided) return false;

  const [aBuf, bBuf] = await Promise.all([
    crypto.subtle.digest("SHA-256", textEncoder.encode(provided)),
    crypto.subtle.digest("SHA-256", textEncoder.encode(expectedToken)),
  ]);
  const a = new Uint8Array(aBuf);
  const b = new Uint8Array(bBuf);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function cacheControlForKey(key) {
  if (key.startsWith("snapshots/")) {
    return "public, max-age=31536000, immutable";
  }
  if (key === "manifest.json") {
    return "public, max-age=15, must-revalidate";
  }
  if (key === "offers.json") {
    return "public, max-age=30, must-revalidate";
  }
  return "public, max-age=60";
}

function jsonResponse(body, status = 200, withCors = false) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(withCors ? CORS_HEADERS : {}),
    },
  });
}

async function readCappedStreamText(stream, maxBytes) {
  if (!stream) return "";
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(merged);
}

function normalizeHex0x(val, expectedHexChars) {
  if (typeof val !== "string") return null;
  const clean = val.trim().toLowerCase().replace(/^0x/, "");
  if (clean.length !== expectedHexChars || !/^[0-9a-f]+$/.test(clean)) return null;
  if (/^0+$/.test(clean)) return null;
  return `0x${clean}`;
}

function normalizeUnsignedStr(val) {
  if (typeof val === "number" && Number.isSafeInteger(val) && val >= 0) {
    return String(val);
  }
  if (typeof val === "string") {
    const clean = val.trim();
    if (UNSIGNED_INT_RE.test(clean)) return clean;
  }
  return null;
}

function canWorkerLiveRefresh(endpointStr) {
  try {
    const u = new URL(endpointStr);
    if (u.protocol !== "https:") return false;
    const port = u.port ? Number(u.port) : 443;
    return port === 443 || port === 8443;
  } catch {
    return false;
  }
}

function normalizeLiveOfferToRow(rawPayload, vettedEntry) {
  if (!rawPayload || typeof rawPayload !== "object") return null;
  const offerObj =
    rawPayload.offer && typeof rawPayload.offer === "object" ? rawPayload.offer : rawPayload;
  if (offerObj.forward) return null;

  const sigStr = normalizeHex0x(
    rawPayload.minerSignature || rawPayload.signature || offerObj.signature || "",
    128
  );
  if (!sigStr || !HEX64_SIG_RE.test(sigStr)) return null;

  const minerAddr = typeof offerObj.miner === "string" ? offerObj.miner.trim() : "";
  const modelHashStr = normalizeHex0x(offerObj.modelHash ?? offerObj.model_hash ?? "", 64);
  const enclaveKeyStr = normalizeHex0x(offerObj.enclaveKey ?? offerObj.enclave_key ?? "", 64);
  const minEscrow = normalizeUnsignedStr(offerObj.minEscrow ?? offerObj.min_escrow);
  const maxDuration = normalizeUnsignedStr(offerObj.maxDuration ?? offerObj.max_duration);
  const expiry = normalizeUnsignedStr(
    offerObj.expiry ?? offerObj.expiryBlock ?? offerObj.expiry_block
  );
  const nonce = normalizeUnsignedStr(offerObj.nonce);
  const precision = offerObj.precision;
  const maxTurns = offerObj.maxTurns ?? offerObj.max_turns;
  const reattestEvery = offerObj.reattestEvery ?? offerObj.reattest_every;
  const capacityHint = offerObj.capacityHint ?? offerObj.capacity_hint;
  const rawFeeProfile = offerObj.feeProfile ?? offerObj.fee_profile;
  const feeProfile =
    rawFeeProfile !== undefined && rawFeeProfile !== null && Number.isSafeInteger(rawFeeProfile)
      ? rawFeeProfile
      : undefined;

  if (
    !minerAddr ||
    !modelHashStr ||
    !enclaveKeyStr ||
    !minEscrow ||
    !maxDuration ||
    !expiry ||
    !nonce ||
    ![precision, maxTurns, reattestEvery, capacityHint].every(Number.isSafeInteger)
  ) {
    return null;
  }

  // Enforce strict cross-artifact binding against collector-vetted entry
  const expectedEnclave = String(vettedEntry?.row?.offer?.enclaveKey || "").toLowerCase();
  const expectedModel = `0x${String(vettedEntry?.model_hash || "").replace(/^0x/, "").toLowerCase()}`;
  if (
    minerAddr !== vettedEntry.miner ||
    modelHashStr !== expectedModel ||
    precision !== vettedEntry.precision_code ||
    (expectedEnclave && enclaveKeyStr !== expectedEnclave)
  ) {
    return null;
  }

  return {
    minerSignature: sigStr,
    offer: {
      miner: minerAddr,
      modelHash: modelHashStr,
      precision,
      enclaveKey: enclaveKeyStr,
      minEscrow,
      maxTurns,
      maxDuration,
      reattestEvery,
      capacityHint,
      expiry,
      nonce,
      ...(feeProfile !== undefined ? { feeProfile } : {}),
    },
  };
}

async function tryRefreshLiveOffer(vettedEntry) {
  const endpoint = String(vettedEntry?.endpoint || "").replace(/\/+$/, "");
  if (!endpoint || !canWorkerLiveRefresh(endpoint)) return null;
  try {
    const resp = await fetch(`${endpoint}/session/offer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "FlopPulse-OfferMirror/0.4.0",
      },
      body: "{}",
      redirect: "error",
      signal: AbortSignal.timeout(LIVE_OFFER_TIMEOUT_MS),
    });
    if (!resp.ok) {
      await resp.body?.cancel();
      return null;
    }
    const text = await readCappedStreamText(resp.body, MAX_LIVE_OFFER_BYTES);
    if (!text) return null;
    const parsed = JSON.parse(text);
    return normalizeLiveOfferToRow(parsed, vettedEntry);
  } catch {
    return null;
  }
}

async function handleGetSessionOffers(url, env) {
  const minerParam = (url.searchParams.get("miner") || "").trim();
  const modelParam = (url.searchParams.get("model") || "").trim();
  const minExpiryParam = (url.searchParams.get("minExpiry") || "").trim();
  const limitParam = (url.searchParams.get("limit") || "100").trim();

  if (minerParam && !SS58_RE.test(minerParam)) {
    return jsonResponse({ ok: false, error: "invalid_miner_ss58" }, 400, true);
  }
  if (modelParam && !HEX32_RE.test(modelParam)) {
    return jsonResponse({ ok: false, error: "invalid_model_hash" }, 400, true);
  }
  if (minExpiryParam && !/^\d{1,12}$/.test(minExpiryParam)) {
    return jsonResponse({ ok: false, error: "invalid_min_expiry" }, 400, true);
  }
  if (!/^\d{1,3}$/.test(limitParam)) {
    return jsonResponse({ ok: false, error: "invalid_limit" }, 400, true);
  }
  const limit = Math.min(100, Math.max(1, Number(limitParam)));
  const minExpiryBig = minExpiryParam ? BigInt(minExpiryParam) : 0n;
  const targetModelHex = modelParam ? modelParam.toLowerCase().replace(/^0x/, "") : "";

  const obj = await env.FLOPPULSE_BUCKET.get("offers.json");
  if (!obj) {
    return jsonResponse({ data: [], count: 0, trusted: false, source: "empty_bucket" }, 200, true);
  }
  const feedText = await readCappedStreamText(obj.body, MAX_OFFERS_FEED_BYTES);
  if (!feedText) {
    return jsonResponse({ data: [], count: 0, trusted: false, error: "feed_too_large" }, 200, true);
  }

  let feed;
  try {
    feed = JSON.parse(feedText);
  } catch {
    return jsonResponse({ data: [], count: 0, trusted: false, error: "invalid_feed_json" }, 200, true);
  }

  if (!feed || feed.finalized_head_trusted !== true || !Array.isArray(feed.offers)) {
    return jsonResponse(
      {
        data: [],
        count: 0,
        trusted: false,
        snapshot_id: feed?.snapshot_id || null,
      },
      200,
      true
    );
  }

  const matched = feed.offers.filter((entry) => {
    if (!entry || typeof entry !== "object" || !entry.row?.offer) return false;
    if (minerParam && entry.miner !== minerParam) return false;
    if (targetModelHex && String(entry.model_hash || "").toLowerCase().replace(/^0x/, "") !== targetModelHex) {
      return false;
    }
    return true;
  });

  // When querying a specific miner (CLI --via offer / flop session offers), attempt live nonce refresh
  // on up to 2 collector-vetted endpoints first, falling back to R2 cached signed offer row.
  let liveRefreshed = new Map();
  if (minerParam && matched.length > 0) {
    const refreshTargets = matched.slice(0, 2);
    const refreshedList = await Promise.all(
      refreshTargets.map(async (entry) => [entry.endpoint, await tryRefreshLiveOffer(entry)])
    );
    liveRefreshed = new Map(refreshedList);
  }

  const rows = [];
  const seenMinerNonce = new Set();
  for (const entry of matched) {
    const candidateRow = liveRefreshed.get(entry.endpoint) || entry.row;
    const expStr = normalizeUnsignedStr(candidateRow?.offer?.expiry);
    const nonceStr = normalizeUnsignedStr(candidateRow?.offer?.nonce);
    if (!expStr || !nonceStr) continue;
    if (BigInt(expStr) < minExpiryBig) continue;
    const dedupKey = `${candidateRow.offer.miner}:${nonceStr}`;
    if (seenMinerNonce.has(dedupKey)) continue;
    seenMinerNonce.add(dedupKey);
    rows.push(candidateRow);
    if (rows.length >= limit) break;
  }

  console.log(
    JSON.stringify({
      event: "floppulse_session_offers_query",
      miner_queried: Boolean(minerParam),
      matched_entries: matched.length,
      returned_rows: rows.length,
      live_refreshed: Array.from(liveRefreshed.values()).filter(Boolean).length,
    })
  );

  return jsonResponse(
    {
      data: rows,
      count: rows.length,
      trusted: true,
      snapshot_id: feed.snapshot_id || null,
      generated_at_utc: feed.generated_at_utc || null,
      finalized_block: feed.finalized_block || null,
    },
    200,
    true
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const key = url.pathname.replace(/^\/+/, "");

    if (request.method === "OPTIONS" && (key === "api/session-offers" || key === "healthz")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if ((request.method === "GET" || request.method === "HEAD") && key === "healthz") {
      return jsonResponse(
        {
          ok: true,
          service: "floppulse-ingest-and-offer-mirror",
          version: "0.4.0",
          bucket: "floppulse-data",
        },
        200,
        true
      );
    }

    if (request.method === "GET" && key === "api/session-offers") {
      return handleGetSessionOffers(url, env);
    }

    if (request.method !== "PUT") {
      return jsonResponse({ ok: false, error: "method_not_allowed" }, 405);
    }

    const authed = await constantTimeBearerMatch(
      request.headers.get("Authorization"),
      env.INGEST_TOKEN
    );
    if (!authed) {
      return jsonResponse({ ok: false, error: "unauthorized" }, 401);
    }

    if (!ALLOWED_KEY_RE.test(key)) {
      return jsonResponse({ ok: false, error: "key_not_allowed", key }, 400);
    }

    const rawBytes = await request.arrayBuffer();
    if (rawBytes.byteLength === 0 || rawBytes.byteLength > MAX_PUT_BYTES) {
      return jsonResponse(
        { ok: false, error: "invalid_payload_size", bytes: rawBytes.byteLength },
        413
      );
    }

    let parsed;
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
      parsed = JSON.parse(text);
    } catch {
      return jsonResponse({ ok: false, error: "invalid_utf8_json" }, 400);
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse({ ok: false, error: "root_must_be_json_object" }, 400);
    }

    // Atomic cutover guard: manifest.json can only point to snapshot/routes/catalog objects already stored in R2
    if (key === "manifest.json") {
      const requiredRefs = [
        parsed?.files?.snapshot,
        parsed?.files?.routes,
        ...(parsed?.files?.catalog ? [parsed.files.catalog] : []),
      ];
      for (const ref of requiredRefs) {
        if (typeof ref !== "string" || !ALLOWED_KEY_RE.test(ref)) {
          return jsonResponse({ ok: false, error: "invalid_manifest_file_ref", ref }, 400);
        }
        const existing = await env.FLOPPULSE_BUCKET.head(ref);
        if (!existing) {
          return jsonResponse(
            { ok: false, error: "manifest_target_missing", target: ref },
            409
          );
        }
      }
    }

    const cacheControl = cacheControlForKey(key);
    await env.FLOPPULSE_BUCKET.put(key, rawBytes, {
      httpMetadata: {
        contentType: "application/json; charset=utf-8",
        cacheControl,
      },
      customMetadata: {
        collectorVersion: String(parsed?.collector?.version || parsed?.collector_version || "unknown"),
        uploadedAtUtc: new Date().toISOString(),
      },
    });

    console.log(
      JSON.stringify({
        event: "floppulse_r2_put",
        key,
        bytes: rawBytes.byteLength,
        cacheControl,
      })
    );

    return jsonResponse(
      { ok: true, key, bytes: rawBytes.byteLength, cache_control: cacheControl },
      200
    );
  },
};
