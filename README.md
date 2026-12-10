# FlopPulse v0.3 — FLOP Testnet Live Offer Router, Dec 9 Compute Telemetry & ROI Gate

> **Unofficial open-source community tool for FLOP Network (`@flop_labs`).**  
> No token, no fundraising, no wallet custody. Grounded in live public Testnet APIs, FLOPScan on-chain registry, Substrate RPC (`runtime 1014047`), and GitHub [`flop-labs/network#1884`](https://github.com/flop-labs/network/issues/1884).

## Why FlopPulse v0.3? / 核心升级亮点

1. **Live `POST /session/offer` Probing & Dust/Capacity Guards (点亮 84% 报价黑箱)**
   - After verifying endpoints via `POST /session/info-proof` (fresh 64-char hex challenge + `genesis_hash` + sr25519 signature), the collector concurrently probes **`POST /session/offer`** on every verified node to illuminate live `minEscrow`, `maxDuration`, `maxTurns`, **`503 FULL` (no free capacity)** states, and **`< 0.05 FLOP` dust quote traps** (e.g., `1e-6 FLOP`).
   - Adds multi-criteria sorting (**Health Score**, **Best `G_n/FLOP`**, **Lowest Escrow**, **Lowest Latency**, **Most 24h Settled**), a **Hide 503 FULL** chip, full list expansion (no 60-row hard cap), and **`@flop-labs/cli@0.12.0`** command generation with calibrated 60s-safe `--max-tokens` (`256` for 32B/27B, `384` for 14B/8B/4B/1.7B) plus explicit Testnet `--indexer` / `forceOpen` advisories.
2. **Authoritative FLOPScan Model Registry & Dec 9 Compute Radar**
   - Syncs **`https://testnet.flopscan.io/api/models`** dynamically for authoritative `gflopsPerToken`, `minVramGb`, and `epochPricePerGflop` — automatically covering newly listed models (`qwen/qwen3.8-27b`, `qwen/qwen3-coder-30b-a3b-instruct-fp8`, etc.) without stale hardcoded tables.
   - Flags **MoE low-`G_n` traps** (`30B-A3B` models yielding only `7 G_n/tok`), displays per-model live offer availability & minimum real escrow, and highlights high-efficiency `qwen/qwen3-14b` (`30 G_n/tok`) and `qwen/qwen3-32b-fp8` (`66 G_n/tok`).
3. **Dec 9 Voucher Compute/Escrow Simulator (`Vouchers = min(escrow, G_n × fixed_price)`)**
   - Interactive simulator showing whether a session is **Compute-Bound** or **Escrow-Capped**, how much `G_n` is required to saturate an escrow (e.g., `0.50 FLOP` = `25M G_n` at `2e-8 FLOP/G_n`), 60s single-turn timeout guardrails, multi-turn compound reliability risk, and capital savings vs `2.50 FLOP` offers.
   - Preserves exact `flop_roi_model.py` unlock-PV parity for Miner GPU gating (with Dec 9 private-cluster & retroactive-recalc risk banner) and the 1.2B Agent pool.
4. **Runtime `1014047` Gas Shock Radar & Snapshot Freshness Monitoring**
   - Direct JSON-RPC `state_getStorage` monitoring of `TransactionPayment.NextFeeMultiplier`, live **`1.3058 × mult`** miner float red line, green/amber/red Agent windows, and public Broker zero-voucher warning.
   - Displays a clickable **Snapshot Freshness Badge** (`Fresh` / `Aged` / `Stale`) with live browser CORS refresh for Gateway `/v1/models` and Faucet `/limits`, backed by a `*/20 * * * *` GitHub Actions collector cadence tuned to avoid free-tier cron throttling.
5. **Anti-Scam & Miner Phishing Guard**
   - Verifies domains against [`flop.finance/official/`](https://flop.finance/official/), warns against known unofficial Solana Pump.fun fake `$FLOP` tokens, and flags third-party order-referral/proxy phishing sites asking miners for private keys.

---

## Quick Start (Local)

```bash
# 1. Collect a fresh live snapshot with /session/info-proof & /session/offer probes (Python 3.12 stdlib only)
python3 scripts/collect.py --max-probes 260 --probe-workers 28 --probe-timeout 5.0 --offer-timeout 4.5

# 2. Run automated test suite & linter
ruff check scripts/collect.py tests/test_floppulse.py
pytest -v tests/test_floppulse.py

# 3. Preview the static site locally
python3 -m http.server 8080 --directory docs
```

## Deploy to GitHub Pages (Zero Cost / 免运维部署)

1. Push this repository to GitHub.
2. In **Settings → Pages**, set **Source** to **Deploy from a branch** → branch `main`, folder **`/docs`**.
3. In **Settings → Actions → General**, allow **Read and write permissions** so [`.github/workflows/collect-snapshot.yml`](.github/workflows/collect-snapshot.yml) can refresh `data/snapshot.json` and `docs/data/snapshot.json` every 20 minutes.
