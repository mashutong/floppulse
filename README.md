# FlopPulse v0.4.1 — Cryptographically Verified FLOP Testnet Offer Router, Signed-Offer Indexer Mirror & Tiered R2 Data Plane

[![Live Dashboard](https://img.shields.io/badge/Dashboard-mashutong.github.io%2Ffloppulse-10b981)](https://mashutong.github.io/floppulse/)
[![manifest.json](https://img.shields.io/badge/R2%20Feed-manifest.json-2563eb)](https://floppulse-data.chsey.xyz/manifest.json)
[![catalog.json](https://img.shields.io/badge/Light%20Catalog-catalog.json-0284c7)](https://floppulse-data.chsey.xyz/catalog.json)
[![routes.json](https://img.shields.io/badge/JSON%20API-routes.json-0ea5e9)](https://floppulse-data.chsey.xyz/routes.json)
[![Offer Indexer](https://img.shields.io/badge/CLI%20Indexer-floppulse--indexer.chsey.xyz-8b5cf6)](https://floppulse-indexer.chsey.xyz/api/session-offers)
[![Verifier](https://img.shields.io/badge/sr25519-%40flop--labs%2Fsdk%200.19.0-f59e0b)](scripts/verify_crypto.mjs)

> **Unofficial open-source community tool for FLOP Network (`@flop_labs`).**  
> No token, no fundraising, no wallet custody. Refreshed **every 10 minutes** into a dedicated **Cloudflare R2 data plane** (`https://floppulse-data.chsey.xyz`) by an isolated wallet-less collector (zero Git write keys on the collector host), verifying live miner endpoints with `@flop-labs/sdk@0.19.0` `sr25519` signatures, strict cross-artifact identity binding, same-block finalized Substrate RPC (`Runtime 1014058`), and community directories from [`flop-labs/network#1884`](https://github.com/flop-labs/network/issues/1884).

---

## Live Read-Only JSON Feeds (Cloudflare R2 · Updated Every 10 Minutes)

All feeds are served from Cloudflare R2 with `Access-Control-Allow-Origin: *`, atomic `manifest.json` cutover, and immutable versioned `snapshots/<id>/*` objects (zero API key required):

| Feed | URL | Purpose |
|---|---|---|
| **Atomic Manifest** | [`https://floppulse-data.chsey.xyz/manifest.json`](https://floppulse-data.chsey.xyz/manifest.json) | Lightweight 60s polling pointer (`snapshot_id`, `finalized_block`, `spec_version`, `finalized_head_trusted`, immutable `snapshots/<id>/*` paths) |
| **First-Paint Catalog** | [`https://floppulse-data.chsey.xyz/catalog.json`](https://floppulse-data.chsey.xyz/catalog.json) | Sub-35 KB network KPIs, Gas Radar, model crowding/weights, Runtime `1014058` economics, ROI constants & anti-scam registry (cuts first-paint download by **80%+**) |
| **Compact Verified Routes** | [`https://floppulse-data.chsey.xyz/routes.json`](https://floppulse-data.chsey.xyz/routes.json) | `sr25519`-verified miners with unified `route_eligible` gate, `cross_artifact_match`, `registry_verified: false` disclosure, `min_escrow_flop`, `expiry_block`, `gn_per_flop_index`, and POSIX-safe CLI commands |
| **Signed-Offer Indexer Mirror** | [`https://floppulse-indexer.chsey.xyz/api/session-offers`](https://floppulse-indexer.chsey.xyz/api/session-offers) | Trustless read-only `GET /api/session-offers` mirror compatible with `@flop-labs/cli@0.14.0 --via offer --indexer` (client CLI locally verifies `sr25519` signatures & on-chain `usedOfferNonces`) |
| **Official Change Radar** | [`https://floppulse-data.chsey.xyz/upstream.json`](https://floppulse-data.chsey.xyz/upstream.json) | Read-only ETag-cached tracker of `flop-labs/network` non-prerelease releases (`cli/v*`, `sdk/v*`), npm `@flop-labs/cli` & `@flop-labs/sdk` latest, and whitelisted official issue states (`#3326`, `#3331`, `#3362`, `#3390`, `#4588`) |
| **Directory & Source Health** | [`https://floppulse-data.chsey.xyz/health.json`](https://floppulse-data.chsey.xyz/health.json) | Per-directory pre-budget discovery vs. probed/skipped/`route_eligible`/`identity_mismatch` counts, pinned RPC finalized head, and upstream health |
| **Full Unverified Directory** | [`https://floppulse-data.chsey.xyz/snapshot.json`](https://floppulse-data.chsey.xyz/snapshot.json) | Complete dataset including offline/unprobed endpoints (lazy-loaded by the web UI only on demand) |
| **Interactive Web UI** | [`https://mashutong.github.io/floppulse/`](https://mashutong.github.io/floppulse/) | Auto-polling dashboard with URL query deep-linking (`?q=brilliant&offer=1&lang=en`), Gas Radar, role-aware Voucher simulator, scenario-gated ROI, and anti-scam verifier |

### 3-Line Agent Integration Example

> **Important:** Always filter on `.route_eligible == true` AND `.finalized_head_trusted == true`, and re-probe `/session/offer` right before locking escrow on-chain. FlopPulse verifies `sr25519` self-signed identity & cross-artifact consistency (`registry_verified: false`, not on-chain `MinerRegistry`).

```bash
# List top 5 strictly route_eligible miners (<= 1.0 FLOP escrow), sorted by G_n/FLOP
curl -s https://floppulse-data.chsey.xyz/routes.json | jq -r '
  "block=\(.finalized_block) trusted=\(.finalized_head_trusted) spec=\(.spec_version) gas=\(.gas_radar.next_fee_multiplier)x (\(.gas_radar.tier))",
  (.routes
    | map(select(.route_eligible == true and .starter_safe == true))
    | sort_by(-(.gn_per_flop_index // 0))
    | .[:5][]
    | "\(.model) | \(.min_escrow_flop) FLOP | \(.gn_per_flop_index) G_n/FLOP | \(.latency_ms)ms | \(.endpoint)")'
```

```bash
# Inspect per-directory pre-budget discovery vs probe/eligible/mismatch counts
curl -s https://floppulse-data.chsey.xyz/health.json | jq -r '
  .directories[] | "\(.id): raw=\(.raw_rows) discovered=\(.discovered_endpoints) probed=\(.probed_endpoints) eligible=\(.route_eligible_endpoints) mismatch=\(.identity_mismatch_endpoints)"'
```

```bash
# Inspect signed spot offers directly via official CLI (no wallet or channel open needed)
npx -y @flop-labs/cli@0.14.0 --network testnet session offers --indexer https://floppulse-indexer.chsey.xyz --json
```

### Shareable Filter Deep Links (For Operators & Agents)

Filter views sync automatically to URL query parameters (`q`, `model`, `source`, `sort`, `verified`, `offer`, `starter`, `hideFull`, `settled`, `lang`, `tab`), e.g.:
- `https://mashutong.github.io/floppulse/?q=brilliant&offer=1&lang=en`
- `https://mashutong.github.io/floppulse/?model=qwen%2Fqwen3-14b&starter=1&hideFull=1`

---

## What's New in v0.4.1 & v0.4.0

- **Runtime `1014058` + `@flop-labs/sdk@0.19.0` + `@flop-labs/cli@0.14.0` & Community Fleet Expansion (`v0.4.1`)**: Upgraded verifier to `@flop-labs/sdk@0.19.0` (including optional `flop-session-self-report-v1` zero-data-retention signature check), aligned Runtime `1014058`, added the 3 new chain models (`thinkingmachines/inkling-2-mini`, `dealignai/qwen4-35b-a3b-uncensored-nvfp4`, `qwen/qwen4-35b-a3b-fp8`), updated live `MinerBlockReward` (`#1,729,879`+) / Faucet / Gaudi 2 & Apple Silicon MLX disclosures, raised active probe budget to `480`, and integrated **outcrop.vc**, **TensorNet** (`flop.tensornet.app`), **keelrack**, **geekciti**, and **Degenerd19** fleets.
- **Tiered R2 Data Plane (`catalog.json` + `routes.json`) & Immutable HTTP Caching (`v0.4.0`)**: First paint loads `<35 KB` `catalog.json` + verified `routes.json` with `force-cache` on content-addressed `snapshots/<id>/*` URLs; the `~1.3 MB` full unverified directory is lazy-loaded only when needed.
- **Trustless Read-Only Offer Indexer Mirror & POSIX-Safe CLI (`v0.4.0`)**: Serves `@flop-labs/sdk@0.19.0` `offerFromRow`-compatible `GET /api/session-offers` at `https://floppulse-indexer.chsey.xyz` with live nonce refresh on vetted endpoints, fixes `--max-duration` capping (`min(offer_duration, policy_cap)`), enforces POSIX single-quote escaping, and auto-switches `>50×` congested sessions to `--quote` dry-run preflight.
- **Scenario-Gated ROI, Normalized Agent Pool & Full Accessibility (`v0.4.0`)**: Separates live Runtime `1014058` role coefficients (`Agent 2.0e-8` vs `Miner 1.7e-8`) from stress scenarios, requires explicit user scenario prices before displaying ROI verdicts, normalizes Agent pool weights (`ownWeight / ((N-1)+ownWeight)`), and ships full WAI-ARIA keyboard tabs, `<760px` mobile stacked cards, and strict CSP.

1. **Strict Identity Binding, Cross-Artifact Verification & Unified `route_eligible` Gate**
   - Rejects `miner_matches_expected: false` immediately (`verification_tier: "identity_mismatch"`) and cross-checks `account`, `enclave_key`, `model_hash`, and `precision_code` between `POST /session/info-proof` and `POST /session/offer`.
   - Eliminates `--via auto` payment commands completely: both collector (`cli_command`) and frontend UI only emit `--via offer` commands when `route_eligible == true` AND the offer has not aged past `offer_stale_after_seconds` (`480s`) or `expiry_block`.
2. **Same-Block Pinned Finalized RPC & Monotonic Anti-Regression Guard**
   - Pins a single `finalized_hash` via `chain_getFinalizedHead` and queries `chain_getHeader`, `state_getRuntimeVersion` (`spec_version`), and `state_getStorage` (`NextFeeMultiplier`) at that exact finalized block.
   - Never substitutes FLOPScan `latest_block` for RPC `finalized_block`; fails closed (`finalized_head_trusted: false`, `route_eligible: 0`) if finalized head is missing or regresses.
3. **SSRF Hardening & Human-Reviewed Governance (`data/policy.json`)**
   - Blocks 3xx HTTP redirects (`_NoRedirectHandler`), pins DNS-resolved public IPs before dialing with TLS SNI preserved (`_PinnedHTTPSHandler`), and restricts non-443 ports to explicit human-reviewed allowlist entries in [`data/policy.json`](data/policy.json).
   - External releases, npm feeds, and GitHub issues NEVER overwrite `data/policy.json`.
4. **Decoupled Cloudflare R2 Data Plane (`floppulse-data.chsey.xyz`) + Least-Privilege Ingest Worker**
   - Moves 10-minute telemetry out of Git `main` history into Cloudflare R2 via [`infra/r2-ingest-worker/worker.js`](infra/r2-ingest-worker/worker.js) (bound exclusively to `floppulse-data`, strict `.json` key allowlist, JSON syntax validation, server-side atomic `manifest.json` guard).
   - Frontend polls `manifest.json` every `60s` when visible (reloading only on `snapshot_id` changes) and degrades aged offers automatically.
5. **Read-Only Official Change Radar & Offline Fork PR Validator**
   - Tracks `flop-labs/network` non-prerelease releases, npm packages, live `spec_version`, and 5 whitelisted issues (`#3326`, `#3331`, `#3362`, `#3390`, `#4588`) using local human-curated titles (zero external markdown/body ingestion).
   - Community PRs touching `data/seed_miners.json` are checked by [`scripts/validate_pr.py`](scripts/validate_pr.py) via [`validate-pr.yml`](.github/workflows/validate-pr.yml) (`pull_request`, `contents: read`, zero secrets, zero network calls).

---

## Add Your Miner Fleet or Directory (PR Welcome)

Operators already integrated include **Brilliant Nodes** (H100 SXM fleet), **TensorNet / TensorMesh**, **outcrop.vc**, **Bitscale.vc**, **FlopMesh**, **TrackingPort**, **euinfer** (EU BF16 fleet), **Tayadesu**, **jiweiqi168**, **Collectif FLOP**, **Silk Nodes**, **keelrack**, **Degenerd19**, **cantsleep18**, **geekciti**, and **mitche666**.

To list your public directory API or standalone HTTPS miner endpoints, open a PR updating [`data/seed_miners.json`](data/seed_miners.json):
- **Directory API** (`directories[]`): public HTTPS (port 443) endpoint returning a JSON array (or `{"data": [...]}` / `{"miners": [...]}`) with `endpoint` (and optional `miner`, `model`, `minEscrowFlop`).
- **Individual nodes** (`seed_endpoints[]`): public HTTPS `endpoint`, SS58 `miner` address, and `model` slug.
- Non-443 ports require a separate maintainer review in `data/policy.json`. All PRs are automatically checked offline for schema, SSRF, and protected-field integrity.

---

## Run Locally

```bash
# 1. Install @flop-labs/sdk@0.19.0 verifier dependencies (one-time)
(cd scripts && npm ci --no-audit --no-fund)

# 2. Collect fresh snapshot + routes + health + upstream + manifest feeds
python3 scripts/collect.py --state-file /tmp/floppulse_state.json --max-probes 560 --probe-workers 40

# 3. Run offline PR validator, JS syntax checks, and automated test suite
python3 scripts/validate_pr.py --head-seed data/seed_miners.json --policy data/policy.json
node --check scripts/verify_crypto.mjs && node --check docs/app.js && node --check infra/r2-ingest-worker/worker.js
pytest -v tests/test_floppulse.py

# 4. Preview the static dashboard locally
python3 -m http.server 8080 --directory docs
```

## License & Security
- MIT License. FlopPulse is strictly read-only and never touches wallets, private keys, mnemonics, or `evidence.key`.
- Security/scam reference: always verify official links at [`https://flop.finance/official/`](https://flop.finance/official/).
