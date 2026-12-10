#!/usr/bin/env python3
"""FlopPulse periodic telemetry collector, live /session/offer prober & health router.

Pure Python 3 standard-library script designed to run in GitHub Actions (or locally)
to bypass browser CORS limits on miner endpoints, FLOPScan APIs, and Substrate RPC.
Outputs a deterministic-schema RFC 8259 JSON snapshot for the static FlopPulse
GitHub Pages frontend and downstream P2 Agent routers.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import contextlib
import datetime as dt
import http.client
import ipaddress
import json
import math
import re
import secrets
import shutil
import ssl
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

USER_AGENT = "FlopPulse-Collector/0.3 (+https://github.com/flop-labs/network)"
TESTNET_GENESIS_HASH = (
    "918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800"
)
RAW_FLOP_DECIMALS = 10**18
FIXED_U128_SCALE = 10**18
TESTNET_FLOP_PER_GN = 2e-8
STARTER_SAFE_MAX_ESCROW_FLOP = 1.0
DUST_ESCROW_FLOOR_FLOP = 0.05  # Protect against 1e-6 FLOP dust quotes in routing & starter-safe counts

# Verified Substrate storage key: Twox128("TransactionPayment") + Twox128("NextFeeMultiplier")
NEXT_FEE_MULTIPLIER_STORAGE_KEY = (
    "0x3f1467a096bcd71a5b6a0c8155e208103f2edf3bdf381debe331ab7446addfdc"
)
TESTNET_RPC_URL = "https://testnet.flop.network"

# Runtime 1014047 empirical fee coefficients (issues #2572 / #2972 / Dec 6 telemetry)
RUNTIME_1014047_MINER_FLOAT_COEFF = 1.3058
RUNTIME_1014047_OPEN_CHANNEL_COEFF = 0.01107
RUNTIME_1014047_SETTLE_COEFF = 0.0103
RUNTIME_1014047_TIMEOUT_COEFF = 0.015
RUNTIME_1014047_REGISTER_EVIDENCE_CAP_FLOP = 0.012

OFFICIAL_ENDPOINTS = {
    "gateway_models": "https://gateway.testnet.flop.network/v1/models",
    "faucet_limits": "https://faucet.flop.network/limits",
    "flopscan_stats": "https://testnet.flopscan.io/api/stats",
    "flopscan_models": "https://testnet.flopscan.io/api/models",
    "public_broker": "https://broker.testnet.flop.network/v1/models",
}

OFFICIAL_ENDPOINT_TIMEOUTS = {
    "gateway_models": 10.0,
    "faucet_limits": 10.0,
    "flopscan_stats": 10.0,
    "flopscan_models": 10.0,
    "public_broker": 4.5,  # Avoid slow timeouts blocking snapshot collection
}

# Fallback G_n / token constants (dynamically overridden by live testnet.flopscan.io/api/models)
MODEL_GN_PER_TOKEN: dict[str, int] = {
    "qwen/qwen3-32b-fp8": 66,
    "qwen/qwen3.8-27b": 52,
    "nousresearch/arete-27b": 52,
    "deepseek-ai/deepseek-v4.1-flash-1017": 33,
    "qwen/qwen3-14b": 30,
    "qwen/qwen2.5-14b-instruct": 30,
    "qwen/qwen3-8b": 17,
    "qwen/qwen2.5-7b-instruct": 16,
    "qwen/qwen2.5-coder-7b-instruct": 16,
    "qwen/qwen3-4b": 9,
    "qwen/qwen3-30b-a3b-fp8": 7,
    "qwen/qwen3-30b-a3b-instruct-2507-fp8": 7,
    "qwen/qwen3-coder-30b-a3b-instruct-fp8": 7,
    "qwen/qwen3-1.7b": 4,
}

# Fallback min VRAM (GB) from FLOP Testnet model registry
MODEL_MIN_VRAM_GB: dict[str, int] = {
    "qwen/qwen3-32b-fp8": 32,
    "qwen/qwen3.8-27b": 52,
    "nousresearch/arete-27b": 51,
    "deepseek-ai/deepseek-v4.1-flash-1017": 476,
    "qwen/qwen3-14b": 28,
    "qwen/qwen2.5-14b-instruct": 28,
    "qwen/qwen3-8b": 16,
    "qwen/qwen2.5-7b-instruct": 15,
    "qwen/qwen2.5-coder-7b-instruct": 15,
    "qwen/qwen3-4b": 8,
    "qwen/qwen3-30b-a3b-fp8": 31,
    "qwen/qwen3-30b-a3b-instruct-2507-fp8": 30,
    "qwen/qwen3-coder-30b-a3b-instruct-fp8": 30,
    "qwen/qwen3-1.7b": 4,
}

PRECISION_LABELS: dict[int, str] = {
    0: "FP32",
    1: "FP16",
    2: "BF16",
    3: "FP8",
    4: "INT8",
}

HEX_RE = re.compile(r"^(?:0x)?[0-9a-fA-F]{64,}$")
SS58_RE = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{46,50}$")
HOSTNAME_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$"
)


def utc_now_iso() -> str:
    return dt.datetime.now(dt.UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _clean_hex(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    return value.strip().lower().removeprefix("0x")


def _safe_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    return num if math.isfinite(num) else None


def _safe_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        cleaned = value.strip().replace(",", "")
        if not cleaned:
            return None
        try:
            return int(cleaned)
        except ValueError:
            return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _normalize_model_slug(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip().lower()
    return cleaned or None


def is_moe_low_gn_model(
    model_slug: str | None,
    gn_per_token: int | None,
    params_billion: float | None = None,
) -> bool:
    """Detect MoE models whose headline parameter count masks low active G_n/token."""
    if not model_slug or gn_per_token is None or gn_per_token > 10:
        return False
    slug = model_slug.lower()
    if "-a3b" in slug or "moe" in slug:
        return True
    return params_billion is not None and params_billion >= 20


def recommended_safe_max_tokens(
    model_slug: str | None,
    gn_per_token: int | None = None,
) -> int:
    """Calibrated single-turn completion cap safe under the 60s FLOP turn timeout."""
    slug = (model_slug or "").lower()
    gn = gn_per_token if gn_per_token is not None else MODEL_GN_PER_TOKEN.get(slug)
    if (gn is not None and gn >= 50) or "32b" in slug or "27b" in slug:
        return 256
    return 384


def parse_atoms_to_flop(raw_value: Any) -> float | None:
    """Parse an explicit integer planck/atom quantity (1e18 scale) without float guesswork."""
    if raw_value is None or isinstance(raw_value, bool):
        return None
    if isinstance(raw_value, int):
        atoms = raw_value
    elif isinstance(raw_value, str):
        cleaned = raw_value.strip().replace(",", "")
        if not cleaned.isdigit():
            return None
        atoms = int(cleaned)
    else:
        return None
    if atoms <= 0:
        return None
    return round(atoms / RAW_FLOP_DECIMALS, 6)


def parse_escrow_to_flop(raw_value: Any, *, already_flop: bool = False) -> float | None:
    """Convert either human FLOP string/number or 18-decimal raw plancks to FLOP."""
    if raw_value is None or isinstance(raw_value, bool):
        return None
    if not already_flop and isinstance(raw_value, str):
        cleaned = raw_value.strip().replace(",", "")
        if cleaned.isdigit() and len(cleaned) >= 10:
            return round(int(cleaned) / RAW_FLOP_DECIMALS, 6)
    num = _safe_float(raw_value)
    if num is None or num < 0:
        return None
    if already_flop:
        return round(num, 6)
    # Raw plancks on Substrate use 18 decimals; values >= 1e6 are raw units
    if num >= 1_000_000:
        return round(num / RAW_FLOP_DECIMALS, 6)
    return round(num, 6)


def normalize_public_https_endpoint(url: Any) -> str | None:
    """Validate and normalize a public HTTPS miner base URL (SSRF-safe)."""
    if not isinstance(url, str):
        return None
    raw = url.strip()
    if not raw or len(raw) > 256:
        return None
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme.lower() != "https":
        return None
    if parsed.username or parsed.password or not parsed.hostname:
        return None
    host = parsed.hostname.lower().rstrip(".")
    if host in {
        "localhost",
        "localhost.localdomain",
        "example.com",
        "example.org",
        "example.net",
    } or host.endswith(
        (
            ".local",
            ".internal",
            ".localhost",
            ".example",
            ".example.com",
            ".example.org",
            ".example.net",
            ".invalid",
            ".test",
        )
    ):
        return None
    # Reject IP literals that are private, loopback, link-local, or reserved
    try:
        ip = ipaddress.ip_address(host)
        if not ip.is_global:
            return None
    except ValueError:
        if not HOSTNAME_RE.match(host):
            return None

    try:
        port = parsed.port
    except ValueError:
        return None
    if port is not None and (port <= 0 or port > 65535):
        return None
    host_part = f"{host}:{port}" if port and port != 443 else host
    return f"https://{host_part}"


def http_json_request(
    url: str,
    *,
    method: str = "GET",
    payload: dict[str, Any] | None = None,
    timeout: float = 10.0,
) -> dict[str, Any]:
    """Perform a fault-tolerant JSON HTTP request with latency & error capture."""
    body_bytes = None
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
    }
    if payload is not None:
        body_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=body_bytes, headers=headers, method=method)
    t0 = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            raw_text = resp.read(2_500_000).decode("utf-8", errors="replace")
            elapsed_ms = round((time.monotonic() - t0) * 1000.0, 1)
            acao = resp.headers.get("Access-Control-Allow-Origin")
            try:
                parsed = json.loads(raw_text)
            except json.JSONDecodeError as exc:
                return {
                    "ok": False,
                    "http_status": status,
                    "latency_ms": elapsed_ms,
                    "acao": acao,
                    "data": None,
                    "error": f"invalid JSON: {exc}",
                }
            return {
                "ok": 200 <= status < 300,
                "http_status": status,
                "latency_ms": elapsed_ms,
                "acao": acao,
                "data": parsed,
                "error": None,
            }
    except urllib.error.HTTPError as exc:
        elapsed_ms = round((time.monotonic() - t0) * 1000.0, 1)
        snippet = ""
        with contextlib.suppress(OSError, http.client.HTTPException):
            snippet = exc.read(400).decode("utf-8", errors="replace").strip()
        return {
            "ok": False,
            "http_status": exc.code,
            "latency_ms": elapsed_ms,
            "acao": exc.headers.get("Access-Control-Allow-Origin") if exc.headers else None,
            "data": None,
            "error": f"HTTP {exc.code}: {snippet[:180]}" if snippet else f"HTTP {exc.code}",
        }
    except (
        urllib.error.URLError,
        TimeoutError,
        OSError,
        http.client.HTTPException,
        ssl.SSLError,
    ) as exc:
        elapsed_ms = round((time.monotonic() - t0) * 1000.0, 1)
        return {
            "ok": False,
            "http_status": None,
            "latency_ms": elapsed_ms,
            "acao": None,
            "data": None,
            "error": str(exc)[:220],
        }


def parse_flopscan_models(
    payload: Any,
) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], float]:
    """Parse authoritative on-chain model metadata from testnet.flopscan.io/api/models."""
    if not isinstance(payload, dict) or not isinstance(payload.get("models"), list):
        return {}, {}, TESTNET_FLOP_PER_GN

    by_slug: dict[str, dict[str, Any]] = {}
    by_hash: dict[str, dict[str, Any]] = {}
    prices: list[float] = []

    for item in payload["models"]:
        if not isinstance(item, dict):
            continue
        meta = item.get("metadata") if isinstance(item.get("metadata"), dict) else {}
        display_name = str(meta.get("name") or "").strip()
        slug = _normalize_model_slug(display_name)
        mhash = _clean_hex(item.get("modelHash"))
        gn = _safe_int(meta.get("gflopsPerToken"))
        min_vram = _safe_int(meta.get("minVramGb"))
        params_b = _safe_float(meta.get("paramsBillion"))
        precs = meta.get("supportedPrecisions")
        prec = str(precs[0]).strip() if isinstance(precs, list) and precs else "BF16"

        raw_price = _safe_int(item.get("epochPricePerGflop"))
        price_flop = (
            raw_price / RAW_FLOP_DECIMALS
            if raw_price is not None and raw_price > 0
            else TESTNET_FLOP_PER_GN
        )
        if price_flop > 0:
            prices.append(price_flop)

        entry = {
            "id": slug,
            "display_name": display_name or slug,
            "model_hash": f"0x{mhash}" if mhash else None,
            "gn_per_token": gn,
            "min_vram_gb": min_vram,
            "params_billion": params_b,
            "precision": prec,
            "epoch_price_per_gflop_flop": price_flop,
            "is_moe_low_gn": is_moe_low_gn_model(slug, gn, params_b),
            "recommended_max_tokens": recommended_safe_max_tokens(slug, gn),
        }
        if slug:
            by_slug[slug] = entry
        if mhash:
            by_hash[mhash] = entry

    ref_price = statistics.median(prices) if prices else TESTNET_FLOP_PER_GN
    return by_slug, by_hash, ref_price


def parse_gateway_models(
    payload: Any,
    *,
    registry_by_slug: dict[str, dict[str, Any]] | None = None,
    registry_by_hash: dict[str, dict[str, Any]] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Parse gateway /v1/models into crowding stats and model_hash -> slug lookup."""
    if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
        return [], {}

    reg_slug = registry_by_slug or {}
    reg_hash = registry_by_hash or {}
    raw_rows: list[dict[str, Any]] = []
    hash_to_slug: dict[str, str] = {}
    total_quotes = 0

    for mhash, rentry in reg_hash.items():
        if rentry.get("id"):
            hash_to_slug[mhash] = rentry["id"]

    for item in payload["data"]:
        if not isinstance(item, dict):
            continue
        slug = str(item.get("id") or "").strip()
        if not slug:
            continue
        slug_key = slug.lower()
        xflop = item.get("x-flop") if isinstance(item.get("x-flop"), dict) else {}
        price_sources = xflop.get("price_sources")
        miner_count = len(price_sources) if isinstance(price_sources, list) else 0
        total_quotes += miner_count

        model_hash = _clean_hex(xflop.get("model_hash"))
        if model_hash:
            hash_to_slug[model_hash] = slug

        reg = reg_slug.get(slug_key) or (reg_hash.get(model_hash) if model_hash else None) or {}
        gn_per_tok = reg.get("gn_per_token")
        if gn_per_tok is None:
            gn_per_tok = MODEL_GN_PER_TOKEN.get(slug_key)

        price_per_gn = _safe_float(reg.get("epoch_price_per_gflop_flop")) or TESTNET_FLOP_PER_GN
        flop_per_1m = round(gn_per_tok * price_per_gn * 1_000_000, 4) if gn_per_tok else None
        cap_tpm = _safe_int(xflop.get("capacity_tpm")) or 0
        precision = str(
            xflop.get("registry_precision")
            or PRECISION_LABELS.get(_safe_int(xflop.get("precision")) or -1, "")
            or reg.get("precision")
            or ""
        )
        min_vram_gb = reg.get("min_vram_gb")
        if min_vram_gb is None:
            min_vram_gb = MODEL_MIN_VRAM_GB.get(slug_key)
        params_b = reg.get("params_billion")
        is_moe = is_moe_low_gn_model(slug_key, gn_per_tok, params_b)

        raw_rows.append(
            {
                "id": slug,
                "name": str(item.get("name") or reg.get("display_name") or slug),
                "registry_model": str(xflop.get("registry_model") or reg.get("display_name") or slug),
                "model_hash": f"0x{model_hash}" if model_hash else reg.get("model_hash"),
                "precision": precision or "BF16",
                "quantization": str(xflop.get("quantization") or "").lower() or None,
                "context_length": _safe_int(item.get("context_length")),
                "miners": miner_count,
                "capacity_tpm": cap_tpm,
                "gn_per_token": gn_per_tok,
                "min_vram_gb": min_vram_gb,
                "epoch_price_per_gflop_flop": price_per_gn,
                "flop_per_1m_tokens": flop_per_1m,
                "is_moe_low_gn": is_moe,
                "recommended_max_tokens": recommended_safe_max_tokens(slug_key, gn_per_tok),
            }
        )

    for row in raw_rows:
        share = (row["miners"] / total_quotes * 100.0) if total_quotes > 0 else 0.0
        row["share_pct"] = round(share, 2)
        if row["miners"] <= 5:
            row["crowding_tier"] = "underserved_niche"
        elif share >= 35.0:
            row["crowding_tier"] = "severely_crowded"
        else:
            row["crowding_tier"] = "moderately_crowded"

    raw_rows.sort(key=lambda r: (-r["miners"], r["id"]))
    return raw_rows, hash_to_slug


def parse_faucet_limits(payload: Any) -> dict[str, Any] | None:
    if not isinstance(payload, dict):
        return None
    faucet = payload.get("faucet") if isinstance(payload.get("faucet"), dict) else {}
    daily = faucet.get("dailyCap") if isinstance(faucet.get("dailyCap"), dict) else {}
    agent = faucet.get("agent") if isinstance(faucet.get("agent"), dict) else {}
    per_client = faucet.get("perClient") if isinstance(faucet.get("perClient"), dict) else {}
    sponsor = payload.get("sponsor") if isinstance(payload.get("sponsor"), dict) else {}
    s_miner = sponsor.get("miner") if isinstance(sponsor.get("miner"), dict) else {}
    s_miner_cap = s_miner.get("capacity") if isinstance(s_miner.get("capacity"), dict) else {}
    s_miner_auto = s_miner.get("automatic") if isinstance(s_miner.get("automatic"), dict) else {}
    s_miner_daily = (
        s_miner.get("dailyNewSponsorships")
        if isinstance(s_miner.get("dailyNewSponsorships"), dict)
        else {}
    )
    s_val = sponsor.get("validator") if isinstance(sponsor.get("validator"), dict) else {}
    s_val_cap = s_val.get("capacity") if isinstance(s_val.get("capacity"), dict) else {}

    limit_flop = _safe_float(daily.get("limitFlop")) or 11_000_000.0
    used_flop = _safe_float(daily.get("usedFlop")) or 0.0
    rem_flop = _safe_float(daily.get("remainingFlop"))
    if rem_flop is None:
        rem_flop = max(0.0, limit_flop - used_flop)
    utilization_pct = round((used_flop / limit_flop) * 100.0, 2) if limit_flop > 0 else 0.0
    refill_cap = _safe_float(agent.get("rolling24HourCapFlop")) or 10.0
    max_equiv_agents = round(used_flop / refill_cap, 1) if refill_cap > 0 else None

    return {
        "as_of": payload.get("asOf"),
        "stale": bool(payload.get("stale", False)),
        "signing_held": bool(payload.get("signingHeld", False)),
        "faucet_status": faucet.get("status"),
        "faucet_funded": faucet.get("funded"),
        "faucet_balance_flop": _safe_float(faucet.get("balanceFlop")),
        "daily_limit_flop": limit_flop,
        "daily_used_flop": used_flop,
        "daily_remaining_flop": rem_flop,
        "daily_utilization_pct": utilization_pct,
        "max_equivalent_full_agents_24h": max_equiv_agents,
        "pending_grants": _safe_int(faucet.get("pendingGrants")),
        "agent_initial_grant_flop": _safe_float(agent.get("grantFlop")) or 1.0,
        "agent_rolling_24h_cap_flop": refill_cap,
        "agent_rollover_requires_spend": bool(agent.get("rolloverRequiresSpend", True)),
        "ip_grants_per_day": _safe_int(per_client.get("ipGrantsPerDay")) or 3,
        "ip_range_grants_per_day": _safe_int(per_client.get("ipRangeGrantsPerDay")) or 20,
        "miner_sponsor_status": s_miner.get("status"),
        "miner_sponsor_active": _safe_int(s_miner_cap.get("active")),
        "miner_sponsor_used": _safe_int(s_miner_cap.get("used")),
        "miner_sponsor_max": _safe_int(s_miner_cap.get("max")),
        "miner_sponsor_unbonding": _safe_int(s_miner_cap.get("unbonding")),
        "miner_sponsor_auto_open": bool(s_miner_auto.get("open", False)),
        "miner_sponsor_auto_uncalibrated": _safe_int(s_miner_auto.get("uncalibrated")),
        "miner_sponsor_auto_max": _safe_int(s_miner_auto.get("max")),
        "miner_sponsor_daily_used": _safe_int(s_miner_daily.get("used")),
        "miner_sponsor_daily_limit": _safe_int(s_miner_daily.get("limit")),
        "validator_sponsor_status": s_val.get("status"),
        "validator_sponsor_used": _safe_int(s_val_cap.get("used")),
        "validator_sponsor_max": _safe_int(s_val_cap.get("max")),
    }


def parse_flopscan_stats(payload: Any) -> dict[str, Any] | None:
    if not isinstance(payload, dict) or "latestBlockNumber" not in payload:
        return None
    finality = payload.get("finality") if isinstance(payload.get("finality"), dict) else {}
    consensus = payload.get("consensus") if isinstance(payload.get("consensus"), dict) else {}
    return {
        "latest_block": _safe_int(payload.get("latestBlockNumber")),
        "tps": _safe_float(payload.get("tps")),
        "avg_block_time_ms": _safe_float(payload.get("avgBlockTime")),
        "registered_miners": _safe_int(payload.get("registeredMiners")),
        "active_validators": _safe_int(payload.get("activeValidators")),
        "active_agents": _safe_int(payload.get("activeAgents")),
        "active_htlcs": _safe_int(payload.get("activeHTLCs")),
        "total_htlcs": _safe_int(payload.get("totalHTLCs")),
        "total_transactions": _safe_int(payload.get("totalTransactions")),
        "tx_volume_24h": _safe_int(payload.get("txVolume24h")),
        "total_accounts": _safe_int(payload.get("totalAccounts")),
        "finality_state": finality.get("state"),
        "finality_lag_blocks": _safe_int(finality.get("finalizedLag")),
        "finality_safe_mode": bool(finality.get("safeMode", False)),
        "consensus_state": consensus.get("state"),
        "consensus_peers": _safe_int(consensus.get("peers")),
        "live_stats_age_seconds": _safe_int(payload.get("liveStatsAgeSeconds")),
    }


def decode_fixed_u128_le(hex_value: Any) -> float | None:
    """Decode Substrate little-endian FixedU128 (1e18 scale) storage hex into a float."""
    if not isinstance(hex_value, str):
        return None
    cleaned = hex_value.strip().lower().removeprefix("0x")
    if len(cleaned) != 32:
        return None
    try:
        raw_bytes = bytes.fromhex(cleaned)
    except ValueError:
        return None
    raw_u128 = int.from_bytes(raw_bytes, byteorder="little", signed=False)
    value = raw_u128 / FIXED_U128_SCALE
    return value if math.isfinite(value) else None


def classify_gas_tier(multiplier: float | None) -> tuple[str, str]:
    """Classify nextFeeMultiplier into (tier, agent_window) thresholds."""
    if multiplier is None or not math.isfinite(multiplier):
        return "unknown", "unknown"
    if multiplier < 20.0:
        return "low", "green"
    if multiplier <= 150.0:
        return "elevated", "amber"
    return "congested", "red"


def build_gas_radar(
    rpc_response: dict[str, Any],
    *,
    rpc_url: str = TESTNET_RPC_URL,
) -> dict[str, Any]:
    """Build gas_radar snapshot block from a state_getStorage JSON-RPC response."""
    raw_hex: str | None = None
    error: str | None = rpc_response.get("error")
    mult: float | None = None

    if rpc_response.get("ok") and isinstance(rpc_response.get("data"), dict):
        data = rpc_response["data"]
        if data.get("error"):
            error = f"RPC error: {str(data['error'])[:180]}"
        else:
            result = data.get("result")
            if isinstance(result, str):
                raw_hex = result.strip()
                mult = decode_fixed_u128_le(raw_hex)
                if mult is None:
                    error = "invalid FixedU128 storage payload"
            else:
                error = "empty state_getStorage result"

    if mult is None:
        return {
            "status": "unavailable",
            "rpc_url": rpc_url,
            "storage_key": NEXT_FEE_MULTIPLIER_STORAGE_KEY,
            "raw_hex": raw_hex,
            "next_fee_multiplier": None,
            "miner_min_float_flop": None,
            "est_open_channel_fee_flop": None,
            "est_settle_fee_flop": None,
            "est_timeout_fee_flop": None,
            "register_evidence_actual_cap_flop": RUNTIME_1014047_REGISTER_EVIDENCE_CAP_FLOP,
            "tier": "unknown",
            "agent_window": "unknown",
            "estimate_basis": (
                "Runtime 1014047 empirical coefficients: "
                "miner_min_float=1.3058*mult (pre-dispatch withdraw_fee preventing 1010), "
                "openChannel≈0.01107*mult, settle≈0.0103*mult, timeout≈0.015*mult."
            ),
            "latency_ms": rpc_response.get("latency_ms"),
            "error": error or "RPC unavailable",
        }

    tier, agent_window = classify_gas_tier(mult)
    return {
        "status": "ok",
        "rpc_url": rpc_url,
        "storage_key": NEXT_FEE_MULTIPLIER_STORAGE_KEY,
        "raw_hex": raw_hex,
        "next_fee_multiplier": round(mult, 4),
        "miner_min_float_flop": round(RUNTIME_1014047_MINER_FLOAT_COEFF * mult, 2),
        "est_open_channel_fee_flop": round(RUNTIME_1014047_OPEN_CHANNEL_COEFF * mult, 4),
        "est_settle_fee_flop": round(RUNTIME_1014047_SETTLE_COEFF * mult, 4),
        "est_timeout_fee_flop": round(RUNTIME_1014047_TIMEOUT_COEFF * mult, 4),
        "register_evidence_actual_cap_flop": RUNTIME_1014047_REGISTER_EVIDENCE_CAP_FLOP,
        "tier": tier,
        "agent_window": agent_window,
        "estimate_basis": (
            "Runtime 1014047 empirical coefficients: "
            "miner_min_float=1.3058*mult (pre-dispatch withdraw_fee preventing 1010), "
            "openChannel≈0.01107*mult, settle≈0.0103*mult, timeout≈0.015*mult."
        ),
        "latency_ms": rpc_response.get("latency_ms"),
        "error": None,
    }


def fetch_next_fee_multiplier_rpc(
    rpc_url: str = TESTNET_RPC_URL,
    *,
    timeout: float = 10.0,
) -> dict[str, Any]:
    """Query TransactionPayment.NextFeeMultiplier via pure-stdlib JSON-RPC POST."""
    payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "state_getStorage",
        "params": [NEXT_FEE_MULTIPLIER_STORAGE_KEY],
    }
    return http_json_request(rpc_url, method="POST", payload=payload, timeout=timeout)


def ingest_directory_records(
    directory: dict[str, Any],
    payload: Any,
    hash_to_slug: dict[str, str],
) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    """Normalize records from heterogeneous community directory schemas."""
    kind = directory.get("kind", "miners_api")
    source_id = str(directory.get("id") or "community")
    operator_default = str(directory.get("operator") or source_id)
    records: list[dict[str, Any]] = []
    onchain_by_addr: dict[str, dict[str, Any]] = {}

    if not isinstance(payload, (dict, list)):
        return records, onchain_by_addr

    if kind == "trackingport_api" and isinstance(payload, dict):
        items = payload.get("miners") if isinstance(payload.get("miners"), list) else []
        for item in items:
            if not isinstance(item, dict):
                continue
            addr = str(item.get("address") or "").strip()
            stats = {
                "settled_24h": _safe_int(item.get("settled24h")),
                "opened_24h": _safe_int(item.get("opened24h")),
                "settled_6h": _safe_int(item.get("settled6h")),
                "accept_rate_24h": _safe_float(item.get("acceptRate24h")),
                "done_rate_24h": _safe_float(item.get("doneRate24h")),
                "success_rate_24h": _safe_float(item.get("successRate24h")),
                "outcomes_24h": item.get("outcomes24h")
                if isinstance(item.get("outcomes24h"), dict)
                else None,
            }
            if addr and SS58_RE.match(addr):
                onchain_by_addr[addr] = stats

            endpoint = normalize_public_https_endpoint(item.get("endpoint"))
            if not endpoint:
                continue
            records.append(
                {
                    "endpoint": endpoint,
                    "miner": addr if SS58_RE.match(addr) else None,
                    "model": str(item.get("latestModel") or "").strip() or None,
                    "min_escrow_flop": None,
                    "max_turns": None,
                    "max_duration_seconds": None,
                    "reported_ready": None,
                    "has_active_offer": False,
                    "gpu": None,
                    "operator": None,
                    "source": source_id,
                    "onchain": stats,
                }
            )
        return records, onchain_by_addr

    if kind == "session_offers_api":
        items = payload.get("data") if isinstance(payload, dict) else payload
        if not isinstance(items, list):
            return records, onchain_by_addr
        for item in items:
            if not isinstance(item, dict):
                continue
            offer = item.get("offer") if isinstance(item.get("offer"), dict) else {}
            endpoint = normalize_public_https_endpoint(
                item.get("endpoint") or offer.get("endpoint")
            )
            if not endpoint:
                continue
            addr = str(offer.get("miner") or item.get("miner") or "").strip()
            mhash = _clean_hex(offer.get("modelHash") or item.get("modelHash"))
            model = str(item.get("model") or item.get("modelSlug") or "").strip() or hash_to_slug.get(
                mhash
            )
            min_escrow = parse_escrow_to_flop(offer.get("minEscrow"), already_flop=False)
            records.append(
                {
                    "endpoint": endpoint,
                    "miner": addr if SS58_RE.match(addr) else None,
                    "model": model,
                    "min_escrow_flop": min_escrow,
                    "max_turns": _safe_int(offer.get("maxTurns")),
                    "max_duration_seconds": _safe_int(offer.get("maxDuration")),
                    "reported_ready": True,
                    "has_active_offer": True,
                    "gpu": None,
                    "operator": operator_default,
                    "source": source_id,
                    "onchain": None,
                }
            )
        return records, onchain_by_addr

    # Default: miners_api (tensormesh, jiweiqi168, tayadesu, collectif-flop, etc.)
    if isinstance(payload, dict):
        items = payload.get("data")
        if not isinstance(items, list) or not items:
            items = payload.get("miners")
    else:
        items = payload
    if not isinstance(items, list):
        return records, onchain_by_addr

    for item in items:
        if not isinstance(item, dict):
            continue
        endpoint = normalize_public_https_endpoint(item.get("endpoint"))
        if not endpoint:
            continue
        addr = str(item.get("miner") or item.get("address") or "").strip()
        mhash = _clean_hex(item.get("modelHash"))
        model = str(item.get("model") or "").strip() or hash_to_slug.get(mhash)
        min_escrow = parse_escrow_to_flop(item.get("minEscrowFlop"), already_flop=True)
        if min_escrow is None and "minEscrow" in item:
            min_escrow = parse_escrow_to_flop(item.get("minEscrow"), already_flop=False)
        ready_val = item.get("ready")
        if ready_val is None:
            ready_val = item.get("workerReady")
        records.append(
            {
                "endpoint": endpoint,
                "miner": addr if SS58_RE.match(addr) else None,
                "model": model,
                "min_escrow_flop": min_escrow,
                "max_turns": _safe_int(item.get("maxTurns")),
                "max_duration_seconds": _safe_int(item.get("maxDurationSeconds")),
                "reported_ready": bool(ready_val) if isinstance(ready_val, bool) else None,
                "has_active_offer": False,
                "gpu": str(item.get("gpu")).strip() if item.get("gpu") else None,
                "operator": str(item.get("operator") or operator_default),
                "source": source_id,
                "onchain": None,
            }
        )
    return records, onchain_by_addr


def merge_miner_candidates(
    records: list[dict[str, Any]],
    onchain_by_addr: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Deduplicate miner endpoints across directories and enrich with on-chain stats."""
    by_endpoint: dict[str, dict[str, Any]] = {}
    for rec in records:
        ep = rec["endpoint"]
        if ep not in by_endpoint:
            by_endpoint[ep] = {
                "endpoint": ep,
                "miner": rec.get("miner"),
                "model": rec.get("model"),
                "min_escrow_flop": rec.get("min_escrow_flop"),
                "max_turns": rec.get("max_turns"),
                "max_duration_seconds": rec.get("max_duration_seconds"),
                "reported_ready": rec.get("reported_ready"),
                "has_active_offer": bool(rec.get("has_active_offer", False)),
                "gpu": rec.get("gpu"),
                "operator": rec.get("operator"),
                "sources": [rec["source"]],
                "onchain": rec.get("onchain"),
            }
            continue

        cur = by_endpoint[ep]
        if rec["source"] not in cur["sources"]:
            cur["sources"].append(rec["source"])
        if not cur["miner"] and rec.get("miner"):
            cur["miner"] = rec["miner"]
        if not cur["model"] and rec.get("model"):
            cur["model"] = rec["model"]
        if rec.get("min_escrow_flop") is not None and (
            cur["min_escrow_flop"] is None or rec["min_escrow_flop"] < cur["min_escrow_flop"]
        ):
            cur["min_escrow_flop"] = rec["min_escrow_flop"]
        if not cur["max_turns"] and rec.get("max_turns"):
            cur["max_turns"] = rec["max_turns"]
        if not cur["max_duration_seconds"] and rec.get("max_duration_seconds"):
            cur["max_duration_seconds"] = rec["max_duration_seconds"]
        if cur["reported_ready"] is None and rec.get("reported_ready") is not None:
            cur["reported_ready"] = rec["reported_ready"]
        if rec.get("has_active_offer"):
            cur["has_active_offer"] = True
        if not cur["gpu"] and rec.get("gpu"):
            cur["gpu"] = rec["gpu"]
        if not cur["operator"] and rec.get("operator"):
            cur["operator"] = rec["operator"]
        if not cur["onchain"] and rec.get("onchain"):
            cur["onchain"] = rec["onchain"]

    merged = list(by_endpoint.values())
    for item in merged:
        addr = item.get("miner")
        if addr and not item.get("onchain") and addr in onchain_by_addr:
            item["onchain"] = onchain_by_addr[addr]
        item["sources"] = sorted(item["sources"])
    return merged


def probe_miner_info_proof(
    endpoint: str,
    *,
    expected_genesis: str = TESTNET_GENESIS_HASH,
    timeout: float = 5.5,
) -> dict[str, Any]:
    """Actively probe POST /session/info-proof with a fresh 64-char hex challenge."""
    challenge = secrets.token_hex(32)
    url = f"{endpoint}/session/info-proof"
    res = http_json_request(url, method="POST", payload={"challenge": challenge}, timeout=timeout)

    if not res["ok"] or not isinstance(res["data"], dict):
        return {
            "probed": True,
            "verified": False,
            "ready": False,
            "http_status": res["http_status"],
            "latency_ms": res["latency_ms"],
            "genesis_match": False,
            "signature_present": False,
            "model_slug": None,
            "registry_model": None,
            "precision": None,
            "image_version": None,
            "error": res["error"] or "non-JSON response",
        }

    data = res["data"]
    genesis = _clean_hex(data.get("genesis_hash"))
    genesis_match = genesis == _clean_hex(expected_genesis)
    sig = str(data.get("signature") or "").strip()
    sig_present = bool(HEX_RE.match(sig))
    ready = bool(data.get("ready") is True)
    mid = data.get("model_identity") if isinstance(data.get("model_identity"), dict) else {}
    img = data.get("image") if isinstance(data.get("image"), dict) else {}
    prec_code = _safe_int(mid.get("precision"))

    verified = ready and genesis_match and sig_present
    return {
        "probed": True,
        "verified": verified,
        "ready": ready,
        "http_status": res["http_status"],
        "latency_ms": res["latency_ms"],
        "genesis_match": genesis_match,
        "signature_present": sig_present,
        "model_slug": str(mid.get("requested_slug") or "").strip() or None,
        "registry_model": str(mid.get("registry_model") or "").strip() or None,
        "precision": PRECISION_LABELS.get(prec_code, None) if prec_code is not None else None,
        "image_version": str(img.get("version") or "").strip() or None,
        "error": None
        if verified
        else (
            "genesis_mismatch"
            if not genesis_match
            else ("not_ready" if not ready else "missing_signature")
        ),
    }


def probe_miner_offer(
    endpoint: str,
    *,
    timeout: float = 4.5,
    dust_floor_flop: float = DUST_ESCROW_FLOOR_FLOP,
) -> dict[str, Any]:
    """Actively probe POST /session/offer for live minEscrow, capacity, and duration limits."""
    url = f"{endpoint}/session/offer"
    res = http_json_request(url, method="POST", payload={}, timeout=timeout)

    if not res["ok"] or not isinstance(res["data"], dict):
        err_text = str(res.get("error") or "offer_unavailable")
        no_cap = res.get("http_status") in {429, 503} or "capacity" in err_text.lower()
        return {
            "probed": True,
            "status": "no_capacity" if no_cap else "unavailable",
            "available": False,
            "no_capacity": no_cap,
            "dust_quote": False,
            "http_status": res["http_status"],
            "latency_ms": res["latency_ms"],
            "miner": None,
            "min_escrow_flop": None,
            "max_duration_seconds": None,
            "max_turns": None,
            "expiry_block": None,
            "signature_present": False,
            "error": err_text[:180],
        }

    data = res["data"]
    if data.get("error"):
        err_text = str(data.get("error"))
        no_cap = "capacity" in err_text.lower()
        return {
            "probed": True,
            "status": "no_capacity" if no_cap else "unavailable",
            "available": False,
            "no_capacity": no_cap,
            "dust_quote": False,
            "http_status": res["http_status"],
            "latency_ms": res["latency_ms"],
            "miner": None,
            "min_escrow_flop": None,
            "max_duration_seconds": None,
            "max_turns": None,
            "expiry_block": None,
            "signature_present": False,
            "error": err_text[:180],
        }

    offer = data.get("offer") if isinstance(data.get("offer"), dict) else data
    sig = str(
        data.get("minerSignature")
        or data.get("signature")
        or offer.get("signature")
        or ""
    ).strip()
    sig_present = len(sig) >= 32

    min_escrow = parse_atoms_to_flop(offer.get("minEscrow"))
    if min_escrow is None:
        min_escrow = parse_escrow_to_flop(
            offer.get("min_escrow_flop") or offer.get("min_escrow") or offer.get("minEscrow"),
            already_flop=False,
        )
    max_dur = _safe_int(offer.get("maxDuration") or offer.get("max_duration"))
    max_turns = _safe_int(offer.get("maxTurns") or offer.get("max_turns"))
    expiry = _safe_int(offer.get("expiry") or offer.get("expiryBlock") or offer.get("expiry_block"))
    raw_miner = str(offer.get("miner") or offer.get("miner_address") or "").strip()
    miner_ss58 = raw_miner if SS58_RE.match(raw_miner) else None

    if min_escrow is None or min_escrow <= 0 or not sig_present:
        return {
            "probed": True,
            "status": "unavailable",
            "available": False,
            "no_capacity": False,
            "dust_quote": False,
            "http_status": res["http_status"],
            "latency_ms": res["latency_ms"],
            "miner": miner_ss58,
            "min_escrow_flop": min_escrow,
            "max_duration_seconds": max_dur if max_dur and max_dur > 0 else None,
            "max_turns": max_turns if max_turns and max_turns > 0 else None,
            "expiry_block": expiry if expiry and expiry > 0 else None,
            "signature_present": sig_present,
            "error": "incomplete_offer_quote",
        }

    is_dust = min_escrow < dust_floor_flop
    return {
        "probed": True,
        "status": "dust_quote" if is_dust else "available",
        "available": not is_dust,
        "no_capacity": False,
        "dust_quote": is_dust,
        "http_status": res["http_status"],
        "latency_ms": res["latency_ms"],
        "miner": miner_ss58,
        "min_escrow_flop": min_escrow,
        "max_duration_seconds": max_dur if max_dur and max_dur > 0 else None,
        "max_turns": max_turns if max_turns and max_turns > 0 else None,
        "expiry_block": expiry if expiry and expiry > 0 else None,
        "signature_present": sig_present,
        "error": "dust_escrow_below_floor" if is_dust else None,
    }


def compute_health_score(miner: dict[str, Any]) -> int:
    """Compute a 0–100 routing health score combining live proof, live offer, 24h done rate, and G_n/FLOP."""
    probe = miner.get("probe") or {}
    if not probe.get("verified"):
        return 0

    score = 35.0
    lat = _safe_float(probe.get("latency_ms"))
    if lat is not None:
        if lat <= 250:
            score += 12.0
        elif lat <= 600:
            score += 9.0
        elif lat <= 1200:
            score += 6.0
        elif lat <= 2500:
            score += 3.0

    onchain = miner.get("onchain") or {}
    dr = _safe_float(onchain.get("done_rate_24h"))
    sr = _safe_float(onchain.get("success_rate_24h"))
    settled = _safe_int(onchain.get("settled_24h")) or 0

    if dr is not None and sr is not None:
        reliability = 0.65 * max(0.0, min(1.0, dr)) + 0.35 * max(0.0, min(1.0, sr))
        score += reliability * 25.0
    elif dr is not None:
        score += max(0.0, min(1.0, dr)) * 25.0
    elif sr is not None:
        score += max(0.0, min(1.0, sr)) * 22.0

    if settled > 0:
        score += min(8.0, math.log10(1.0 + settled) * 3.2)

    offer_probe = miner.get("offer_probe") if isinstance(miner.get("offer_probe"), dict) else {}
    offer_status = offer_probe.get("status")
    if offer_status == "available":
        score += 12.0
    elif offer_status == "no_capacity":
        score -= 8.0
    elif offer_status == "dust_quote" or miner.get("dust_quote_warning"):
        score -= 10.0
    elif miner.get("has_active_offer"):
        score += 6.0

    gn_per_flop = _safe_float(miner.get("gn_per_flop_index"))
    if gn_per_flop is not None and not miner.get("dust_quote_warning"):
        if gn_per_flop >= 50.0:
            score += 8.0
        elif gn_per_flop >= 25.0:
            score += 6.0
        elif gn_per_flop >= 12.0:
            score += 3.0

    min_escrow = _safe_float(miner.get("min_escrow_flop"))
    if (
        min_escrow is not None
        and DUST_ESCROW_FLOOR_FLOP <= min_escrow <= STARTER_SAFE_MAX_ESCROW_FLOP
        and not miner.get("dust_quote_warning")
    ):
        score += 4.0

    return max(0, min(100, round(score)))


def build_cli_command(miner: dict[str, Any], *, starter: bool = False) -> str | None:
    """Construct verified `flop` CLI 0.12.0 direct-session command (runtime 1014047)."""
    addr = miner.get("miner")
    ep = miner.get("endpoint")
    model = miner.get("model")
    if not addr or not ep or not model:
        return None
    min_escrow = _safe_float(miner.get("min_escrow_flop"))
    is_dust = bool(miner.get("dust_quote_warning")) or (
        min_escrow is not None and min_escrow < DUST_ESCROW_FLOOR_FLOP
    )
    if is_dust:
        min_escrow = None

    if starter:
        if min_escrow is None:
            max_flop = 0.9
        elif min_escrow <= STARTER_SAFE_MAX_ESCROW_FLOP:
            max_flop = max(0.5, min_escrow)
        else:
            max_flop = min_escrow
    else:
        max_flop = max(DUST_ESCROW_FLOOR_FLOP, min_escrow) if min_escrow is not None else 0.9
    max_flop_str = f"{max_flop:.2f}".rstrip("0").rstrip(".")

    has_offer = bool(miner.get("has_active_offer"))
    probe = miner.get("probe")
    is_verified = True if not isinstance(probe, dict) else bool(probe.get("verified"))
    via_mode = "offer" if (has_offer and is_verified) else "auto"

    offer_dur = _safe_int(miner.get("max_duration_seconds"))
    if has_offer and offer_dur is not None and 0 < offer_dur <= 600:
        max_duration = offer_dur
    else:
        max_duration = 1200

    rec_tokens = _safe_int(miner.get("recommended_max_tokens")) or recommended_safe_max_tokens(
        model, _safe_int(miner.get("gn_per_token"))
    )
    wallet_flag = " --new-wallet" if starter else ""
    return (
        f"flop --network testnet session run{wallet_flag} "
        f"--miner {addr} "
        f"--endpoint {ep} "
        f"--model {model} "
        f"--max-flop {max_flop_str} "
        f"--max-tokens {rec_tokens} "
        f"--max-duration {max_duration} "
        f"--via {via_mode} "
        f'--prompt "Summarize Proof of Inference in two concise sentences."'
    )


def _monthly_pv_factor(annual_rate: float, years: float, tranches_per_year: int = 12) -> float:
    n = max(1, round(years * tranches_per_year))
    total = sum((1.0 + annual_rate) ** (-k / tranches_per_year) for k in range(1, n + 1))
    return total / n


def build_roi_model_constants() -> dict[str, Any]:
    """Embed exact protocol & unlock PV constants aligned with flop_roi_model.py."""
    unlock_specs = {
        "conservative": {
            "annual_discount_rate": 0.60,
            "miner_unlock_years": 2.0,
            "miner_execution_haircut": 0.45,
            "agent_spend_years": 1.5,
            "agent_compute_utility_factor": 0.15,
            "validator_operational_haircut": 0.25,
        },
        "base": {
            "annual_discount_rate": 0.35,
            "miner_unlock_years": 1.5,
            "miner_execution_haircut": 0.25,
            "agent_spend_years": 1.0,
            "agent_compute_utility_factor": 0.45,
            "validator_operational_haircut": 0.15,
        },
        "optimistic": {
            "annual_discount_rate": 0.18,
            "miner_unlock_years": 1.0,
            "miner_execution_haircut": 0.10,
            "agent_spend_years": 0.5,
            "agent_compute_utility_factor": 0.80,
            "validator_operational_haircut": 0.05,
        },
    }

    unlock_pv: dict[str, dict[str, float]] = {"miner": {}, "agent": {}, "validator": {}}
    for profile, p in unlock_specs.items():
        r = p["annual_discount_rate"]
        m_ann = _monthly_pv_factor(r, p["miner_unlock_years"])
        a_ann = _monthly_pv_factor(r, p["agent_spend_years"])
        v_ann = _monthly_pv_factor(r, 10.0)
        unlock_pv["miner"][profile] = round(
            0.25 + 0.75 * (1.0 - p["miner_execution_haircut"]) * m_ann, 6
        )
        unlock_pv["agent"][profile] = round(
            (0.25 + 0.75 * p["agent_compute_utility_factor"]) * a_ann, 6
        )
        unlock_pv["validator"][profile] = round(
            (1.0 - p["validator_operational_haircut"]) * v_ann, 6
        )

    return {
        "genesis_airdrop_total_flop": 4_400_000_000,
        "miner_pool_flop": 1_200_000_000,
        "agent_pool_flop": 1_200_000_000,
        "validator_pool_flop": 1_200_000_000,
        "ecosystem_reserve_flop": 800_000_000,
        "year_10_total_supply_flop": 18_090_000_000,
        "tge_initial_float_flop": 459_000_000,
        "faq_reference_price_usd": 0.10,
        "voucher_start_block": 448_897,
        "voucher_start_date": "2026-11-30",
        "campaign_expires_utc": "2027-02-28T06:51:00Z",
        "default_scoring_days": 90,
        "testnet_max_days": 90,
        "network_avg_h100e_per_miner": round(226.02 / 364.0, 6),
        "go_roi_multiple_threshold": 1.5,
        "unlock_pv_factors": unlock_pv,
        "hardware_presets": [
            {
                "id": "cloud_a4000_16gb",
                "label_zh": "云端 1x A4000 16GB ($0.17/hr, qwen3-1.7b, 0.15 H100e)",
                "label_en": "Cloud 1x A4000 16GB ($0.17/hr, qwen3-1.7b, 0.15 H100e)",
                "gpu_hourly_usd": 0.17,
                "watchdog_hourly_usd": 0.0,
                "gpu_count": 1,
                "h100e_weight": 0.15,
                "testnet_supported": True,
                "note_zh": "@mycndota 12/6 基准：$4.08/天；但 12/9 新规按 G_n 计分后 1.7B 仅 4 G_n/tok，且面临私密 32B 算力集中与追溯重算不确定性",
                "note_en": "@mycndota Dec 6 benchmark: $4.08/day; note Dec 9 G_n rule gives 1.7B only 4 G_n/tok amid concentrated 32B clusters & retroactive uncertainty",
            },
            {
                "id": "owned_idle_4090",
                "label_zh": "自有闲置 >=16GB NVIDIA Linux (仅电费)",
                "label_en": "Owned Idle >=16GB NVIDIA Linux (Power Only)",
                "gpu_hourly_usd": 0.042,
                "watchdog_hourly_usd": 0.0,
                "gpu_count": 1,
                "h100e_weight": 0.35,
                "testnet_supported": True,
                "note_zh": "350W @ $0.12/kWh = $1.008/天；12/9 新规下 14B 需 >=28GB VRAM（32B-FP8 需 >=32GB），需综合评估 2h 审计罚没风险",
                "note_en": "350W @ $0.12/kWh = $1.008/day; under Dec 9 rules 14B requires >=28GB VRAM (32B-FP8 >=32GB); weigh 2h audit slashing risk",
            },
            {
                "id": "spheron_a6000_live_gn",
                "label_zh": "Spheron 单卡 A6000 + 值守机 (gpus.flop 实测 0.15x)",
                "label_en": "Spheron 1x A6000 + Watchdog (Live 0.15 H100e)",
                "gpu_hourly_usd": 0.5555,
                "watchdog_hourly_usd": 0.12,
                "gpu_count": 1,
                "h100e_weight": 0.15,
                "testnet_supported": True,
                "note_zh": "Ampere A6000 非原生 FP8（跑 32B-FP8 仅约 7 tok/s 易撞 60s 轮次超时）；云卡须严格守住 >=1.5x 安全边际",
                "note_en": "Ampere A6000 lacks native FP8 (~7 tok/s on 32B-FP8, risking 60s turn timeouts); require >=1.5x margin before renting",
            },
            {
                "id": "spheron_a6000_proxy",
                "label_zh": "Spheron 单卡 A6000 + 值守机 (0.30x 代理基准)",
                "label_en": "Spheron 1x A6000 + Watchdog (0.30 H100e Proxy)",
                "gpu_hourly_usd": 0.5555,
                "watchdog_hourly_usd": 0.12,
                "gpu_count": 1,
                "h100e_weight": 0.30,
                "testnet_supported": True,
                "note_zh": "@mycndota 实测成本 $0.5555/hr + $0.12/hr 值守 = $16.212/天",
                "note_en": "@mycndota measured $0.5555/hr + $0.12/hr watchdog = $16.212/day",
            },
            {
                "id": "mycndota_dual_a6000",
                "label_zh": "@mycndota 实测双卡栈 (2x A6000 + 值守机)",
                "label_en": "@mycndota Dual A6000 Stack (2x A6000 + Watchdog)",
                "gpu_hourly_usd": 0.5555,
                "watchdog_hourly_usd": 0.12,
                "gpu_count": 2,
                "h100e_weight": 0.30,
                "testnet_supported": True,
                "note_zh": "实测 m1($0.576) + m2($0.535) + 值守($0.12) = $29.544/天",
                "note_en": "Measured m1($0.576) + m2($0.535) + watchdog($0.12) = $29.544/day",
            },
            {
                "id": "cloud_h100_monthly",
                "label_zh": "云端 H100 80GB 包月 (1.00 H100e)",
                "label_en": "Cloud H100 80GB Monthly (1.00 H100e)",
                "gpu_hourly_usd": 2.9903,
                "watchdog_hourly_usd": 0.0,
                "gpu_count": 1,
                "h100e_weight": 1.00,
                "testnet_supported": True,
                "note_zh": "$71.77/天 ($6,028/84天)，前置现金流压力最大",
                "note_en": "$71.77/day ($6,028/84d), highest upfront cash burn",
            },
            {
                "id": "cloud_mi300x_blocked",
                "label_zh": "AMD MI300X (测试网 ROCm 不可运行 — 仅理论参考)",
                "label_en": "AMD MI300X (Testnet ROCm Blocked — Ref Only)",
                "gpu_hourly_usd": 1.9903,
                "watchdog_hourly_usd": 0.0,
                "gpu_count": 1,
                "h100e_weight": 1.32,
                "testnet_supported": False,
                "note_zh": "官方矿工镜像强制 NVIDIA CUDA，gpus.flop.finance 标注 blocked (#296)",
                "note_en": "Official miner pack requires NVIDIA CUDA; gpus.flop.finance marks blocked (#296)",
            },
        ],
    }


def select_probe_targets(
    candidates: list[dict[str, Any]],
    max_probes: int,
    *,
    registry_by_slug: dict[str, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Prioritize high-G_n, actively settling, and offer-bearing endpoints when capping probe count."""
    reg = registry_by_slug or {}

    def _model_tier(model_slug: str | None) -> int:
        slug = _normalize_model_slug(model_slug)
        if not slug:
            return 2
        gn = (reg.get(slug) or {}).get("gn_per_token")
        if gn is None:
            gn = MODEL_GN_PER_TOKEN.get(slug)
        if gn is not None and gn >= 30:
            return 0  # High-G_n tier: 32B-FP8 (66), 27B (52), DeepSeek (33), 14B (30)
        if gn is not None and gn >= 15:
            return 1  # Mid tier: 8B / 7B
        return 2  # Low G_n / MoE (<= 9) or unknown

    def priority_key(c: dict[str, Any]) -> tuple[int, int, int, int, int, int, str]:
        sources = set(c.get("sources") or [])
        # Always include explicitly submitted operator PR / curated directory nodes in probe budget
        is_curated = 0 if (sources - {"trackingport"}) else 1
        tier = _model_tier(c.get("model"))
        onchain = c.get("onchain") or {}
        settled = _safe_int(onchain.get("settled_24h")) or 0
        has_settled = 0 if settled > 0 else 1
        starter = (
            0
            if (
                c.get("min_escrow_flop") is not None
                and DUST_ESCROW_FLOOR_FLOP <= c["min_escrow_flop"] <= STARTER_SAFE_MAX_ESCROW_FLOP
            )
            else 1
        )
        has_offer = 0 if c.get("has_active_offer") else 1
        return (is_curated, tier, has_settled, starter, has_offer, -settled, c["endpoint"])

    ordered = sorted(candidates, key=priority_key)
    return ordered[:max_probes]


def collect_snapshot(
    seed_path: Path,
    *,
    max_probes: int = 260,
    probe_workers: int = 28,
    probe_timeout: float = 5.0,
    offer_timeout: float = 4.5,
    skip_probes: bool = False,
    skip_offer_probes: bool = False,
) -> dict[str, Any]:
    """Run the full FlopPulse collection, cryptographic info-proof, and live /session/offer pipeline."""
    seed_cfg = json.loads(seed_path.read_text(encoding="utf-8"))
    genesis_hash = _clean_hex(seed_cfg.get("testnet_genesis_hash") or TESTNET_GENESIS_HASH)
    directories = seed_cfg.get("directories", [])
    seed_endpoints = seed_cfg.get("seed_endpoints", [])

    source_health: dict[str, dict[str, Any]] = {}

    # 1. Fetch official endpoints, RPC nextFeeMultiplier, & community directories concurrently
    fetch_jobs: dict[str, tuple[str, float]] = {
        key: (url, OFFICIAL_ENDPOINT_TIMEOUTS.get(key, 10.0))
        for key, url in OFFICIAL_ENDPOINTS.items()
    }
    for d in directories:
        dir_timeout = _safe_float(d.get("timeout_seconds")) or (
            4.5 if d.get("id") == "flopmesh" else 9.0
        )
        fetch_jobs[f"dir:{d['id']}"] = (d["url"], dir_timeout)

    raw_results: dict[str, dict[str, Any]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        future_map = {
            pool.submit(http_json_request, url, timeout=t): key
            for key, (url, t) in fetch_jobs.items()
        }
        rpc_fut = pool.submit(fetch_next_fee_multiplier_rpc, TESTNET_RPC_URL, timeout=10.0)
        future_map[rpc_fut] = "rpc:next_fee_multiplier"
        for fut in concurrent.futures.as_completed(future_map):
            key = future_map[fut]
            raw_results[key] = fut.result()

    # 2. Parse official endpoints (including authoritative flopscan /api/models) & gas radar
    fm_res = raw_results["flopscan_models"]
    registry_by_slug, registry_by_hash, ref_price_per_gn = (
        parse_flopscan_models(fm_res["data"])
        if fm_res["ok"]
        else ({}, {}, TESTNET_FLOP_PER_GN)
    )
    source_health["flopscan_models"] = {
        "url": OFFICIAL_ENDPOINTS["flopscan_models"],
        "status": "ok" if fm_res["ok"] and registry_by_slug else "degraded",
        "http_status": fm_res["http_status"],
        "latency_ms": fm_res["latency_ms"],
        "acao": fm_res["acao"],
        "item_count": len(registry_by_slug),
        "error": fm_res["error"],
    }

    gw_res = raw_results["gateway_models"]
    models, hash_to_slug = (
        parse_gateway_models(
            gw_res["data"],
            registry_by_slug=registry_by_slug,
            registry_by_hash=registry_by_hash,
        )
        if gw_res["ok"]
        else ([], {h: r["id"] for h, r in registry_by_hash.items() if r.get("id")})
    )
    source_health["gateway_models"] = {
        "url": OFFICIAL_ENDPOINTS["gateway_models"],
        "status": "ok" if gw_res["ok"] and models else "degraded",
        "http_status": gw_res["http_status"],
        "latency_ms": gw_res["latency_ms"],
        "acao": gw_res["acao"],
        "item_count": len(models),
        "error": gw_res["error"],
    }

    faucet_res = raw_results["faucet_limits"]
    faucet_summary = parse_faucet_limits(faucet_res["data"]) if faucet_res["ok"] else None
    source_health["faucet_limits"] = {
        "url": OFFICIAL_ENDPOINTS["faucet_limits"],
        "status": "ok" if faucet_summary else "degraded",
        "http_status": faucet_res["http_status"],
        "latency_ms": faucet_res["latency_ms"],
        "acao": faucet_res["acao"],
        "error": faucet_res["error"],
    }

    scan_res = raw_results["flopscan_stats"]
    flopscan_summary = parse_flopscan_stats(scan_res["data"]) if scan_res["ok"] else None
    source_health["flopscan_stats"] = {
        "url": OFFICIAL_ENDPOINTS["flopscan_stats"],
        "status": "ok" if flopscan_summary else "degraded",
        "http_status": scan_res["http_status"],
        "latency_ms": scan_res["latency_ms"],
        "acao": scan_res["acao"],
        "error": scan_res["error"],
    }

    broker_res = raw_results["public_broker"]
    broker_models = (
        broker_res["data"].get("data")
        if broker_res["ok"] and isinstance(broker_res["data"], dict)
        else None
    )
    broker_ok = isinstance(broker_models, list) and len(broker_models) > 0
    source_health["public_broker"] = {
        "url": OFFICIAL_ENDPOINTS["public_broker"],
        "status": "ok" if broker_ok else "degraded",
        "http_status": broker_res["http_status"],
        "latency_ms": broker_res["latency_ms"],
        "acao": broker_res["acao"],
        "item_count": len(broker_models) if isinstance(broker_models, list) else 0,
        "vouchers_earned": 0,
        "advisory": (
            "Free public broker calls earn 0 Agent Vouchers; "
            "API keygen has experienced #2976 (client_address_unknown) outages."
        ),
        "error": broker_res["error"],
    }

    rpc_res = raw_results["rpc:next_fee_multiplier"]
    gas_radar = build_gas_radar(rpc_res, rpc_url=TESTNET_RPC_URL)
    source_health["rpc_fee_multiplier"] = {
        "url": TESTNET_RPC_URL,
        "status": "ok" if gas_radar["status"] == "ok" else "degraded",
        "http_status": rpc_res["http_status"],
        "latency_ms": rpc_res["latency_ms"],
        "acao": rpc_res["acao"],
        "error": gas_radar["error"],
    }

    # 3. Aggregate community directories + seed endpoints
    all_records: list[dict[str, Any]] = []
    onchain_by_addr: dict[str, dict[str, Any]] = {}
    directory_reports: list[dict[str, Any]] = []

    for d in directories:
        res = raw_results[f"dir:{d['id']}"]
        recs, addr_stats = (
            ingest_directory_records(d, res["data"], hash_to_slug) if res["ok"] else ([], {})
        )
        all_records.extend(recs)
        onchain_by_addr.update(addr_stats)
        directory_reports.append(
            {
                "id": d["id"],
                "name": d["name"],
                "operator": d["operator"],
                "homepage": d.get("homepage"),
                "status": "ok" if res["ok"] else "error",
                "http_status": res["http_status"],
                "latency_ms": res["latency_ms"],
                "discovered_endpoints": len(recs),
                "error": res["error"],
            }
        )

    for s in seed_endpoints:
        ep = normalize_public_https_endpoint(s.get("endpoint"))
        if not ep:
            continue
        addr = str(s.get("miner") or "").strip()
        all_records.append(
            {
                "endpoint": ep,
                "miner": addr if SS58_RE.match(addr) else None,
                "model": s.get("model"),
                "min_escrow_flop": None,
                "max_turns": None,
                "max_duration_seconds": None,
                "reported_ready": None,
                "has_active_offer": False,
                "gpu": None,
                "operator": s.get("operator", "issue-1884"),
                "source": s.get("source", "issue-1884-seed"),
                "onchain": None,
            }
        )

    merged_miners = merge_miner_candidates(all_records, onchain_by_addr)

    # 4. Actively probe endpoints with POST /session/info-proof
    if not skip_probes and merged_miners:
        targets = select_probe_targets(
            merged_miners,
            max_probes=max_probes,
            registry_by_slug=registry_by_slug,
        )
        target_eps = {t["endpoint"] for t in targets}
        probe_results: dict[str, dict[str, Any]] = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=probe_workers) as pool:
            fut_map = {
                pool.submit(
                    probe_miner_info_proof,
                    t["endpoint"],
                    expected_genesis=genesis_hash,
                    timeout=probe_timeout,
                ): t["endpoint"]
                for t in targets
            }
            for fut in concurrent.futures.as_completed(fut_map):
                ep = fut_map[fut]
                probe_results[ep] = fut.result()

        for m in merged_miners:
            if m["endpoint"] in target_eps:
                pr = probe_results[m["endpoint"]]
                m["probe"] = pr
                # Authoritative live model from signed info-proof overrides directory hint
                if pr.get("model_slug"):
                    m["model"] = pr["model_slug"]
                if pr.get("precision"):
                    m["precision"] = pr["precision"]
                if pr.get("image_version"):
                    m["image_version"] = pr["image_version"]
            else:
                m["probe"] = {
                    "probed": False,
                    "verified": False,
                    "ready": False,
                    "http_status": None,
                    "latency_ms": None,
                    "genesis_match": False,
                    "signature_present": False,
                    "error": "not_sampled_in_cap",
                }
    else:
        for m in merged_miners:
            m["probe"] = {
                "probed": False,
                "verified": False,
                "ready": False,
                "http_status": None,
                "latency_ms": None,
                "genesis_match": False,
                "signature_present": False,
                "error": "probes_skipped",
            }

    # 4b. Actively probe verified miners via POST /session/offer to illuminate unlisted escrows & capacity
    verified_miners = [m for m in merged_miners if m["probe"].get("verified")]
    if not skip_probes and not skip_offer_probes and verified_miners:
        offer_results: dict[str, dict[str, Any]] = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=probe_workers) as pool:
            ofut_map = {
                pool.submit(
                    probe_miner_offer,
                    m["endpoint"],
                    timeout=offer_timeout,
                    dust_floor_flop=DUST_ESCROW_FLOOR_FLOP,
                ): m["endpoint"]
                for m in verified_miners
            }
            for fut in concurrent.futures.as_completed(ofut_map):
                ep = ofut_map[fut]
                offer_results[ep] = fut.result()

        for m in merged_miners:
            ep = m["endpoint"]
            if ep not in offer_results:
                m["offer_probe"] = None
                m["offer_source"] = "directory" if m.get("has_active_offer") else None
                continue
            op = offer_results[ep]
            m["offer_probe"] = op
            if op["status"] == "available":
                m["min_escrow_flop"] = op["min_escrow_flop"]
                if op.get("max_duration_seconds"):
                    m["max_duration_seconds"] = op["max_duration_seconds"]
                if op.get("max_turns"):
                    m["max_turns"] = op["max_turns"]
                if not m.get("miner") and op.get("miner"):
                    m["miner"] = op["miner"]
                m["has_active_offer"] = True
                m["offer_source"] = "live_probe"
                m["dust_quote_warning"] = False
            elif op["status"] == "dust_quote":
                m["min_escrow_flop"] = op["min_escrow_flop"]
                if not m.get("miner") and op.get("miner"):
                    m["miner"] = op["miner"]
                m["has_active_offer"] = False
                m["offer_source"] = "live_probe_dust"
                m["dust_quote_warning"] = True
            elif op["status"] == "no_capacity":
                m["has_active_offer"] = False
                m["offer_source"] = "live_probe_full"
            else:
                m["offer_source"] = "directory" if m.get("has_active_offer") else None
    else:
        for m in merged_miners:
            m["offer_probe"] = None
            m["offer_source"] = "directory" if m.get("has_active_offer") else None

    # 5. Enrich G_n metrics, starter-safety (0.05..1.0 FLOP), health score, and verified CLI 0.12.0 commands
    for m in merged_miners:
        slug_key = _normalize_model_slug(m.get("model"))
        reg = registry_by_slug.get(slug_key or "") or {}
        gn = reg.get("gn_per_token")
        if gn is None and slug_key:
            gn = MODEL_GN_PER_TOKEN.get(slug_key)
        m["gn_per_token"] = gn
        m["recommended_max_tokens"] = recommended_safe_max_tokens(slug_key, gn)
        m["is_moe_low_gn"] = is_moe_low_gn_model(slug_key, gn, reg.get("params_billion"))

        escrow = _safe_float(m.get("min_escrow_flop"))
        is_dust = bool(m.get("dust_quote_warning")) or (
            escrow is not None and 0 < escrow < DUST_ESCROW_FLOOR_FLOP
        )
        m["dust_quote_warning"] = is_dust
        if is_dust:
            m["starter_safe"] = False
            m["gn_per_flop_index"] = None
        else:
            m["starter_safe"] = (
                True
                if (escrow is not None and DUST_ESCROW_FLOOR_FLOP <= escrow <= STARTER_SAFE_MAX_ESCROW_FLOP)
                else (False if escrow is not None else None)
            )
            m["gn_per_flop_index"] = (
                round(gn / escrow, 2) if (gn is not None and escrow is not None and escrow >= DUST_ESCROW_FLOOR_FLOP) else None
            )

        m["health_score"] = compute_health_score(m)
        m["cli_command"] = build_cli_command(m, starter=False)
        m["cli_starter_command"] = build_cli_command(m, starter=True)

    merged_miners.sort(
        key=lambda m: (
            0 if m["probe"].get("verified") else 1,
            -m["health_score"],
            m["probe"].get("latency_ms") if m["probe"].get("latency_ms") is not None else 999999.0,
            m["endpoint"],
        )
    )

    verified_count = sum(1 for m in merged_miners if m["probe"].get("verified"))
    probed_count = sum(1 for m in merged_miners if m["probe"].get("probed"))
    starter_ready_count = sum(
        1 for m in merged_miners if m["probe"].get("verified") and m.get("starter_safe") is True
    )
    active_offer_ready_count = sum(
        1 for m in merged_miners if m["probe"].get("verified") and m.get("has_active_offer")
    )
    live_offer_avail = sum(
        1
        for m in merged_miners
        if isinstance(m.get("offer_probe"), dict) and m["offer_probe"].get("status") == "available"
    )
    live_offer_full = sum(
        1
        for m in merged_miners
        if isinstance(m.get("offer_probe"), dict) and m["offer_probe"].get("status") == "no_capacity"
    )
    live_offer_dust = sum(
        1
        for m in merged_miners
        if isinstance(m.get("offer_probe"), dict) and m["offer_probe"].get("status") == "dust_quote"
    )
    escrow_known_verified = sum(
        1
        for m in merged_miners
        if m["probe"].get("verified") and m.get("min_escrow_flop") is not None
    )

    total_gateway_quotes = sum(row["miners"] for row in models)
    niche_models = [row["id"] for row in models if row["crowding_tier"] == "underserved_niche"]

    # Model-level verified direct miner & live offer pricing rollups
    verified_by_model: dict[str, int] = {}
    offer_avail_by_model: dict[str, int] = {}
    min_escrow_by_model: dict[str, float] = {}
    for m in merged_miners:
        if not m["probe"].get("verified") or not m.get("model"):
            continue
        mod = m["model"]
        verified_by_model[mod] = verified_by_model.get(mod, 0) + 1
        op = m.get("offer_probe") if isinstance(m.get("offer_probe"), dict) else {}
        if op.get("status") == "available" or m.get("has_active_offer"):
            offer_avail_by_model[mod] = offer_avail_by_model.get(mod, 0) + 1
        esc = _safe_float(m.get("min_escrow_flop"))
        if (
            esc is not None
            and esc >= DUST_ESCROW_FLOOR_FLOP
            and not m.get("dust_quote_warning")
            and (mod not in min_escrow_by_model or esc < min_escrow_by_model[mod])
        ):
            min_escrow_by_model[mod] = esc

    for row in models:
        row["verified_direct_miners"] = verified_by_model.get(row["id"], 0)
        row["offer_available_miners"] = offer_avail_by_model.get(row["id"], 0)
        row["min_live_escrow_flop"] = min_escrow_by_model.get(row["id"])

    # Build authoritative registry catalog for frontend Dec 9 compute/escrow voucher simulator
    catalog_by_slug: dict[str, dict[str, Any]] = {}
    for slug_key, rentry in registry_by_slug.items():
        catalog_by_slug[slug_key] = {
            "id": slug_key,
            "name": rentry.get("display_name") or slug_key,
            "gn_per_token": rentry.get("gn_per_token"),
            "min_vram_gb": rentry.get("min_vram_gb"),
            "epoch_price_per_gflop_flop": rentry.get("epoch_price_per_gflop_flop"),
            "is_moe_low_gn": rentry.get("is_moe_low_gn", False),
            "recommended_max_tokens": rentry.get("recommended_max_tokens", 384),
        }
    for row in models:
        sk = row["id"].lower()
        if sk not in catalog_by_slug:
            catalog_by_slug[sk] = {
                "id": row["id"],
                "name": row.get("name") or row["id"],
                "gn_per_token": row.get("gn_per_token"),
                "min_vram_gb": row.get("min_vram_gb"),
                "epoch_price_per_gflop_flop": row.get("epoch_price_per_gflop_flop") or ref_price_per_gn,
                "is_moe_low_gn": row.get("is_moe_low_gn", False),
                "recommended_max_tokens": row.get("recommended_max_tokens", 384),
            }
    registry_catalog = sorted(
        [v for v in catalog_by_slug.values() if v.get("gn_per_token")],
        key=lambda x: (-(x["gn_per_token"] or 0), x["id"]),
    )

    return {
        "schema_version": "1.0.0",
        "generated_at_utc": utc_now_iso(),
        "collector": {
            "name": "FlopPulse-Collector",
            "version": "0.3.0",
            "mode": "live_probe" if not skip_probes else "directory_only",
            "offer_probing": not (skip_probes or skip_offer_probes),
            "testnet_genesis_hash": f"0x{genesis_hash}",
        },
        "protocol_economics": {
            "voucher_rule_date": "2026-12-09",
            "voucher_formula": "min(escrow_flop, G_n_processed * fixed_price_per_gn)",
            "epoch_price_per_gflop_flop": ref_price_per_gn,
            "dust_escrow_floor_flop": DUST_ESCROW_FLOOR_FLOP,
            "escrow_cap_gn_at_0_5_flop": round(0.5 / ref_price_per_gn) if ref_price_per_gn > 0 else 25_000_000,
            "cli_version": "0.12.0",
            "registry_models": registry_catalog,
        },
        "gas_radar": gas_radar,
        "source_health": source_health,
        "directories": directory_reports,
        "network": {
            "flopscan": flopscan_summary,
            "faucet": faucet_summary,
            "summary": {
                "total_gateway_model_quotes": total_gateway_quotes,
                "gateway_models_count": len(models),
                "niche_models": niche_models,
                "discovered_direct_miners": len(merged_miners),
                "probed_direct_miners": probed_count,
                "verified_ready_miners": verified_count,
                "escrow_known_verified_miners": escrow_known_verified,
                "starter_safe_verified_miners": starter_ready_count,
                "active_offer_verified_miners": active_offer_ready_count,
                "live_offer_available_miners": live_offer_avail,
                "live_offer_full_miners": live_offer_full,
                "live_offer_dust_miners": live_offer_dust,
            },
        },
        "models": models,
        "miners": merged_miners,
        "roi_constants": build_roi_model_constants(),
        "anti_scam": seed_cfg.get("anti_scam", {}),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Collect live Flop Network telemetry, verify /session/info-proof, and probe live /session/offer quotes."
    )
    default_root = Path(__file__).resolve().parent.parent
    parser.add_argument(
        "--seed",
        type=Path,
        default=default_root / "data" / "seed_miners.json",
        help="Path to seed_miners.json registry",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=default_root / "data" / "snapshot.json",
        help="Primary snapshot JSON output path",
    )
    parser.add_argument(
        "--copy-to",
        type=Path,
        default=default_root / "docs" / "data" / "snapshot.json",
        help="Secondary static site snapshot copy path (pass '' to disable)",
    )
    parser.add_argument(
        "--max-probes",
        type=int,
        default=260,
        help="Maximum number of miner endpoints to actively probe via POST /session/info-proof",
    )
    parser.add_argument(
        "--probe-workers",
        type=int,
        default=28,
        help="Concurrent worker threads for probing miners",
    )
    parser.add_argument(
        "--probe-timeout",
        type=float,
        default=5.0,
        help="Per-miner info-proof HTTP timeout in seconds",
    )
    parser.add_argument(
        "--offer-timeout",
        type=float,
        default=4.5,
        help="Per-miner POST /session/offer HTTP timeout in seconds",
    )
    parser.add_argument(
        "--skip-probes",
        action="store_true",
        help="Skip active POST /session/info-proof & /session/offer probes (directory & official APIs only)",
    )
    parser.add_argument(
        "--skip-offer-probes",
        action="store_true",
        help="Skip secondary POST /session/offer probes on verified miners",
    )
    args = parser.parse_args(argv)

    snapshot = collect_snapshot(
        args.seed,
        max_probes=max(1, args.max_probes),
        probe_workers=max(1, args.probe_workers),
        probe_timeout=max(1.0, args.probe_timeout),
        offer_timeout=max(1.0, args.offer_timeout),
        skip_probes=args.skip_probes,
        skip_offer_probes=args.skip_offer_probes,
    )

    serialized = json.dumps(snapshot, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(serialized, encoding="utf-8")

    if args.copy_to and str(args.copy_to) != "":
        args.copy_to.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(args.output, args.copy_to)

    summary = snapshot["network"]["summary"]
    scan = snapshot["network"]["flopscan"] or {}
    faucet = snapshot["network"]["faucet"] or {}
    gas = snapshot.get("gas_radar") or {}
    broker = snapshot.get("source_health", {}).get("public_broker") or {}
    print(
        f"[FlopPulse v0.3] Snapshot written to {args.output} "
        f"| block={scan.get('latest_block')} "
        f"| gas_mult={gas.get('next_fee_multiplier')} ({gas.get('tier')}, float={gas.get('miner_min_float_flop')} FLOP) "
        f"| broker={broker.get('status')} "
        f"| models={summary['gateway_models_count']} ({summary['total_gateway_model_quotes']} quotes) "
        f"| miners={summary['verified_ready_miners']}/{summary['probed_direct_miners']} verified "
        f"(escrow_known={summary['escrow_known_verified_miners']}, "
        f"live_offer={summary['live_offer_available_miners']}, "
        f"full={summary['live_offer_full_miners']}, "
        f"dust={summary['live_offer_dust_miners']}, "
        f"starter-safe={summary['starter_safe_verified_miners']}, "
        f"discovered={summary['discovered_direct_miners']}) "
        f"| faucet_24h={faucet.get('daily_utilization_pct')}%"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
