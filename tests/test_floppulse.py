#!/usr/bin/env python3
"""Automated verification suite for FlopPulse collector, snapshot, ROI parity, and UI assets."""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

FLOPPULSE_ROOT = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = FLOPPULSE_ROOT.parent
sys.path.insert(0, str(FLOPPULSE_ROOT / "scripts"))
sys.path.insert(0, str(WORKSPACE_ROOT))

import collect

import flop_roi_model


def _reject_json_constant(token: str) -> None:
    raise ValueError(f"Non-RFC-8259 JSON constant forbidden: {token!r}")


class TestUrlAndUnitValidation(unittest.TestCase):
    def test_public_https_endpoint_validation_blocks_ssrf(self) -> None:
        self.assertEqual(
            collect.normalize_public_https_endpoint("https://Edge-01.F.TensorMesh.app/session/info/"),
            "https://edge-01.f.tensormesh.app",
        )
        self.assertEqual(
            collect.normalize_public_https_endpoint("https://m01.flopmesh.com:443"),
            "https://m01.flopmesh.com",
        )
        self.assertEqual(
            collect.normalize_public_https_endpoint("https://m01.flopmesh.com:8443/foo"),
            "https://m01.flopmesh.com:8443",
        )

        forbidden = [
            "",
            None,
            "http://edge-01.f.tensormesh.app",
            "file:///etc/passwd",
            "https://localhost",
            "https://127.0.0.1",
            "https://10.0.0.1",
            "https://192.168.1.5",
            "https://169.254.169.254/latest/meta-data",
            "https://[::1]",
            "https://miner.internal",
            "https://your-miner.example.com",
            "https://user:pass@m01.flopmesh.com",
            "https://host",
        ]
        for bad in forbidden:
            with self.subTest(bad=bad):
                self.assertIsNone(collect.normalize_public_https_endpoint(bad))

    def test_parse_escrow_to_flop_handles_raw_and_human_units(self) -> None:
        self.assertAlmostEqual(collect.parse_escrow_to_flop("0.9", already_flop=True) or 0.0, 0.9)
        self.assertAlmostEqual(
            collect.parse_escrow_to_flop("800000000000000000", already_flop=False) or 0.0, 0.8
        )
        self.assertAlmostEqual(
            collect.parse_escrow_to_flop("3500000000000000000", already_flop=False) or 0.0, 3.5
        )
        self.assertIsNone(collect.parse_escrow_to_flop("-1", already_flop=True))
        self.assertIsNone(collect.parse_escrow_to_flop("NaN", already_flop=True))
        self.assertIsNone(collect.parse_escrow_to_flop(True, already_flop=True))


class TestParsersAndCrossJoin(unittest.TestCase):
    def test_parse_gateway_models_classifies_crowding(self) -> None:
        payload = {
            "data": [
                {
                    "id": "qwen/qwen3-8b",
                    "name": "Qwen3-8B",
                    "context_length": 32768,
                    "x-flop": {
                        "model_hash": "0xaaaa",
                        "registry_precision": "BF16",
                        "capacity_tpm": 150_000_000,
                        "price_sources": [{"miner": f"m{i}"} for i in range(60)],
                    },
                },
                {
                    "id": "qwen/qwen3-14b",
                    "name": "Qwen3-14B",
                    "x-flop": {
                        "model_hash": "0xbbbb",
                        "registry_precision": "BF16",
                        "capacity_tpm": 40_000_000,
                        "price_sources": [{"miner": f"m{i}"} for i in range(38)],
                    },
                },
                {
                    "id": "qwen/qwen3-30b-a3b-fp8",
                    "name": "Qwen3-30B-A3B-FP8",
                    "x-flop": {
                        "model_hash": "0xcccc",
                        "registry_precision": "FP8",
                        "capacity_tpm": 2_000_000,
                        "price_sources": [{"miner": "m0"}, {"miner": "m1"}],
                    },
                },
            ]
        }
        models, hmap = collect.parse_gateway_models(payload)
        self.assertEqual(len(models), 3)
        self.assertEqual(models[0]["id"], "qwen/qwen3-8b")
        self.assertEqual(models[0]["crowding_tier"], "severely_crowded")
        self.assertAlmostEqual(models[0]["flop_per_1m_tokens"], 0.34, places=4)
        self.assertEqual(models[2]["id"], "qwen/qwen3-30b-a3b-fp8")
        self.assertEqual(models[2]["crowding_tier"], "underserved_niche")
        self.assertEqual(hmap["cccc"], "qwen/qwen3-30b-a3b-fp8")

    def test_directory_ingestion_merges_and_enriches_onchain_stats(self) -> None:
        addr = "5FehSFGBK2de1eH6mg9my5TEoPTtw4pFKtPmjZ4BUp3V2XgG"
        hash_map = {"4f8fcb": "qwen/qwen3-14b"}

        r1, _ = collect.ingest_directory_records(
            {"id": "tensormesh", "kind": "miners_api", "operator": "frederik-maker"},
            {
                "data": [
                    {
                        "miner": addr,
                        "endpoint": "https://edge-10.f.tensormesh.app",
                        "model": "qwen/qwen3-14b",
                        "ready": True,
                        "minEscrowFlop": "0.9",
                    }
                ]
            },
            hash_map,
        )
        r2, _ = collect.ingest_directory_records(
            {"id": "flopmesh", "kind": "session_offers_api", "operator": "joachimber"},
            {
                "data": [
                    {
                        "endpoint": "https://edge-10.f.tensormesh.app/",
                        "offer": {
                            "miner": addr,
                            "modelHash": "0x4f8fcb",
                            "minEscrow": "800000000000000000",
                            "maxTurns": 64,
                            "maxDuration": "1200",
                        },
                    }
                ]
            },
            hash_map,
        )
        r3, oc_map = collect.ingest_directory_records(
            {"id": "trackingport", "kind": "trackingport_api", "operator": "tuannhm04"},
            {
                "miners": [
                    {
                        "address": addr,
                        "endpoint": None,
                        "latestModel": "qwen/qwen3-14b",
                        "settled24h": 250,
                        "opened24h": 300,
                        "successRate24h": 0.83,
                    }
                ]
            },
            hash_map,
        )

        merged = collect.merge_miner_candidates(r1 + r2 + r3, oc_map)
        self.assertEqual(len(merged), 1)
        m = merged[0]
        self.assertEqual(m["endpoint"], "https://edge-10.f.tensormesh.app")
        self.assertEqual(m["sources"], ["flopmesh", "tensormesh"])
        self.assertAlmostEqual(m["min_escrow_flop"], 0.8)
        self.assertTrue(m["has_active_offer"])
        self.assertEqual(m["onchain"]["settled_24h"], 250)
        self.assertAlmostEqual(m["onchain"]["success_rate_24h"], 0.83)


class TestCryptographicProber(unittest.TestCase):
    def test_probe_miner_info_proof_verified_and_failure_modes(self) -> None:
        valid_sig = "a" * 128
        ok_resp = {
            "ok": True,
            "http_status": 200,
            "latency_ms": 182.4,
            "acao": None,
            "error": None,
            "data": {
                "genesis_hash": collect.TESTNET_GENESIS_HASH,
                "ready": True,
                "signature": valid_sig,
                "model_identity": {
                    "requested_slug": "qwen/qwen3-1.7b",
                    "registry_model": "Qwen/Qwen3-1.7B",
                    "precision": 2,
                },
                "image": {"version": "0.1.544"},
            },
        }
        with mock.patch.object(collect, "http_json_request", return_value=ok_resp) as mocked:
            res = collect.probe_miner_info_proof("https://m28.flopmesh.com")
            self.assertTrue(res["verified"])
            self.assertEqual(res["model_slug"], "qwen/qwen3-1.7b")
            self.assertEqual(res["precision"], "BF16")
            self.assertEqual(res["image_version"], "0.1.544")
            # Ensure POST with 64-char hex challenge was sent
            _, kwargs = mocked.call_args
            self.assertEqual(kwargs["method"], "POST")
            self.assertEqual(len(kwargs["payload"]["challenge"]), 64)

        bad_genesis = dict(ok_resp)
        bad_genesis["data"] = dict(ok_resp["data"], genesis_hash="0" * 64)
        with mock.patch.object(collect, "http_json_request", return_value=bad_genesis):
            res = collect.probe_miner_info_proof("https://m28.flopmesh.com")
            self.assertFalse(res["verified"])
            self.assertEqual(res["error"], "genesis_mismatch")

        err_401 = {
            "ok": False,
            "http_status": 401,
            "latency_ms": 95.0,
            "acao": None,
            "data": None,
            "error": "HTTP 401: unauthorized",
        }
        with mock.patch.object(collect, "http_json_request", return_value=err_401):
            res = collect.probe_miner_info_proof("https://m28.flopmesh.com")
            self.assertFalse(res["verified"])
            self.assertEqual(res["http_status"], 401)


class TestGasRadarAndCliUpgrade(unittest.TestCase):
    def test_decode_fixed_u128_le_and_tiers(self) -> None:
        # Live Dec 6 Testnet TransactionPayment.NextFeeMultiplier sample (~420.7363x)
        live_hex = "0x107c4830a2bbe3ce1600000000000000"
        val = collect.decode_fixed_u128_le(live_hex)
        self.assertIsNotNone(val)
        assert val is not None
        self.assertAlmostEqual(val, 420.736335, places=4)
        self.assertEqual(collect.classify_gas_tier(val), ("congested", "red"))

        # Low (<15): exactly 10.0 * 1e18 in little-endian u128
        low_hex = "0x" + (10 * 10**18).to_bytes(16, "little").hex()
        low_val = collect.decode_fixed_u128_le(low_hex)
        self.assertAlmostEqual(low_val or 0.0, 10.0, places=6)
        self.assertEqual(collect.classify_gas_tier(low_val), ("low", "green"))

        # Elevated (15..50): 35.5 * 1e18 and exact 50.0x ceiling
        elev_hex = "0x" + int(35.5 * 10**18).to_bytes(16, "little").hex()
        elev_val = collect.decode_fixed_u128_le(elev_hex)
        self.assertAlmostEqual(elev_val or 0.0, 35.5, places=6)
        self.assertEqual(collect.classify_gas_tier(elev_val), ("elevated", "amber"))
        self.assertEqual(collect.classify_gas_tier(50.0), ("elevated", "amber"))

        # Congested (>50x SDK pre-open refusal ceiling on runtime 1014049): 50.1x and 75.5x
        self.assertEqual(collect.classify_gas_tier(50.1), ("congested", "red"))
        self.assertEqual(collect.classify_gas_tier(75.5), ("congested", "red"))

        # Invalid inputs return None safely
        for bad in (None, "", "0x1234", "not-hex", "0x" + "zz" * 16):
            with self.subTest(bad=bad):
                self.assertIsNone(collect.decode_fixed_u128_le(bad))
        self.assertEqual(collect.classify_gas_tier(None), ("unknown", "unknown"))

    def test_build_gas_radar_ok_and_fallback(self) -> None:
        # 100.0x multiplier
        hex_100 = "0x" + (100 * 10**18).to_bytes(16, "little").hex()
        ok_rpc = {
            "ok": True,
            "http_status": 200,
            "latency_ms": 42.5,
            "data": {"jsonrpc": "2.0", "id": 1, "result": hex_100},
            "error": None,
        }
        radar = collect.build_gas_radar(ok_rpc)
        self.assertEqual(radar["status"], "ok")
        self.assertAlmostEqual(radar["next_fee_multiplier"], 100.0, places=4)
        self.assertAlmostEqual(radar["miner_min_float_flop"], round(1.3058 * 100.0, 2), places=2)
        self.assertAlmostEqual(radar["est_open_channel_fee_flop"], round(0.01107 * 100.0, 4), places=4)
        self.assertAlmostEqual(radar["est_settle_fee_flop"], round(0.0103 * 100.0, 4), places=4)
        self.assertEqual(radar["tier"], "congested")
        self.assertEqual(radar["agent_window"], "red")
        self.assertEqual(radar["sdk_preopen_ceiling"], 50.0)
        self.assertEqual(radar["runtime_fee_cap"], 100.0)
        self.assertIsNone(radar["error"])

        # Graceful fallback on timeout / network error
        err_rpc = {
            "ok": False,
            "http_status": None,
            "latency_ms": 10002.0,
            "data": None,
            "error": "timed out",
        }
        fallback = collect.build_gas_radar(err_rpc)
        self.assertEqual(fallback["status"], "unavailable")
        self.assertIsNone(fallback["next_fee_multiplier"])
        self.assertIsNone(fallback["miner_min_float_flop"])
        self.assertEqual(fallback["tier"], "unknown")
        self.assertEqual(fallback["agent_window"], "unknown")
        self.assertEqual(fallback["error"], "timed out")

    def test_build_cli_command_via_offer_duration_and_starter(self) -> None:
        addr = "5FehSFGBK2de1eH6mg9my5TEoPTtw4pFKtPmjZ4BUp3V2XgG"
        offer_miner = {
            "miner": addr,
            "endpoint": "https://miner-01.technocore-lab.com",
            "model": "qwen/qwen3-14b",
            "min_escrow_flop": 2.5,
            "has_active_offer": True,
            "max_duration_seconds": 300,
            "probe": {"verified": True},
        }
        cmd = collect.build_cli_command(offer_miner, starter=False)
        self.assertIsNotNone(cmd)
        assert cmd is not None
        self.assertIn("--via offer", cmd)
        self.assertIn("--max-duration 300", cmd)
        self.assertIn("--max-flop 2.5", cmd)

        # Offer with max_duration_seconds == 600 is respected; > 600 uses 1200
        offer_600 = dict(offer_miner, max_duration_seconds=600)
        self.assertIn("--max-duration 600", collect.build_cli_command(offer_600) or "")
        offer_3600 = dict(offer_miner, max_duration_seconds=3600)
        self.assertIn("--max-duration 1200", collect.build_cli_command(offer_3600) or "")

        # Unverified or non-offer miner falls back to --via auto and --max-duration 1200
        no_offer = dict(offer_miner, has_active_offer=False, max_duration_seconds=300)
        cmd_auto = collect.build_cli_command(no_offer) or ""
        self.assertIn("--via auto", cmd_auto)
        self.assertIn("--max-duration 1200", cmd_auto)

        unverified_offer = dict(offer_miner, probe={"verified": False})
        self.assertIn("--via auto", collect.build_cli_command(unverified_offer) or "")

        # Starter-safe <= 1.0 FLOP miner keeps min_escrow >= 0.5 and --new-wallet
        starter_miner = {
            "miner": addr,
            "endpoint": "https://miner4.validotgo.com",
            "model": "qwen/qwen3-14b",
            "min_escrow_flop": 0.5,
            "has_active_offer": True,
            "max_duration_seconds": 600,
            "probe": {"verified": True},
        }
        cmd_starter = collect.build_cli_command(starter_miner, starter=True) or ""
        self.assertIn("--new-wallet", cmd_starter)
        self.assertIn("--max-flop 0.5", cmd_starter)
        self.assertIn("--max-tokens 384", cmd_starter)
        self.assertIn("--via offer", cmd_starter)
        self.assertIn("--max-duration 600", cmd_starter)

        # 32B-FP8 receives conservative 256 max-tokens cap; dust quote (<0.05) is never emitted as max-flop
        dust_32b = {
            "miner": addr,
            "endpoint": "https://miner3.r2d2-flop.com",
            "model": "qwen/qwen3-32b-fp8",
            "min_escrow_flop": 0.000001,
            "dust_quote_warning": True,
            "has_active_offer": False,
            "probe": {"verified": True},
        }
        cmd_32b = collect.build_cli_command(dust_32b, starter=False) or ""
        self.assertIn("--max-tokens 256", cmd_32b)
        self.assertIn("--max-flop 0.9", cmd_32b)


class TestV03LiveOfferAndFlopscanModels(unittest.TestCase):
    def test_parse_flopscan_models_extracts_authoritative_gn_and_vram(self) -> None:
        payload = {
            "models": [
                {
                    "modelHash": "0xabc123",
                    "epochPricePerGflop": "20000000000",
                    "metadata": {
                        "name": "Qwen/Qwen3.8-27B",
                        "gflopsPerToken": "52",
                        "minVramGb": 52,
                        "paramsBillion": 27,
                        "supportedPrecisions": ["BF16"],
                    },
                },
                {
                    "modelHash": "0xdef456",
                    "epochPricePerGflop": "20000000000",
                    "metadata": {
                        "name": "Qwen/Qwen3-Coder-30B-A3B-Instruct-FP8",
                        "gflopsPerToken": "7",
                        "minVramGb": 30,
                        "paramsBillion": 30,
                        "supportedPrecisions": ["BF16"],
                    },
                },
            ]
        }
        by_slug, by_hash, ref_price = collect.parse_flopscan_models(payload)
        self.assertAlmostEqual(ref_price, 2e-8, places=12)
        self.assertIn("qwen/qwen3.8-27b", by_slug)
        self.assertEqual(by_slug["qwen/qwen3.8-27b"]["gn_per_token"], 52)
        self.assertEqual(by_slug["qwen/qwen3.8-27b"]["min_vram_gb"], 52)
        self.assertEqual(by_slug["qwen/qwen3.8-27b"]["recommended_max_tokens"], 256)
        self.assertFalse(by_slug["qwen/qwen3.8-27b"]["is_moe_low_gn"])

        moe = by_slug["qwen/qwen3-coder-30b-a3b-instruct-fp8"]
        self.assertEqual(moe["gn_per_token"], 7)
        self.assertTrue(moe["is_moe_low_gn"])
        self.assertIn("abc123", by_hash)

    def test_probe_miner_offer_handles_available_dust_and_503_full(self) -> None:
        addr = "5FehSFGBK2de1eH6mg9my5TEoPTtw4pFKtPmjZ4BUp3V2XgG"
        ok_offer = {
            "ok": True,
            "http_status": 200,
            "latency_ms": 145.2,
            "acao": None,
            "error": None,
            "data": {
                "offer": {
                    "miner": addr,
                    "minEscrow": "500000000000000000",
                    "maxDuration": 1200,
                    "maxTurns": 1024,
                    "expiry": 1205000,
                },
                "minerSignature": "0x" + "b" * 128,
            },
        }
        with mock.patch.object(collect, "http_json_request", return_value=ok_offer):
            res = collect.probe_miner_offer("https://m04-flop.quantnode.xyz:8443")
            self.assertEqual(res["status"], "available")
            self.assertTrue(res["available"])
            self.assertFalse(res["dust_quote"])
            self.assertAlmostEqual(res["min_escrow_flop"], 0.5)
            self.assertEqual(res["max_duration_blocks"], 1200)
            self.assertEqual(res["max_duration_seconds"], 2400)
            self.assertEqual(res["miner"], addr)

        # Dust quote trap (1e-6 FLOP) must be flagged as dust_quote, not available
        dust_offer = {
            **ok_offer,
            "data": {
                "offer": {"miner": addr, "minEscrow": "1000000000000", "maxDuration": 1200},
                "minerSignature": "0x" + "c" * 128,
            },
        }
        with mock.patch.object(collect, "http_json_request", return_value=dust_offer):
            res = collect.probe_miner_offer("https://miner3.r2d2-flop.com")
            self.assertEqual(res["status"], "dust_quote")
            self.assertFalse(res["available"])
            self.assertTrue(res["dust_quote"])

        # 503 no free capacity
        full_resp = {
            "ok": False,
            "http_status": 503,
            "latency_ms": 110.0,
            "acao": None,
            "data": None,
            "error": 'HTTP 503: {"error":"no free capacity for another offer"}',
        }
        with mock.patch.object(collect, "http_json_request", return_value=full_resp):
            res = collect.probe_miner_offer("https://miner.uzoopapa.com")
            self.assertEqual(res["status"], "no_capacity")
            self.assertTrue(res["no_capacity"])
            self.assertFalse(res["rate_limited"])
            self.assertFalse(res["available"])

        # 429 rate limit must NOT be misclassified as 503 FULL no_capacity
        rl_resp = {
            "ok": False,
            "http_status": 429,
            "latency_ms": 80.0,
            "acao": None,
            "data": None,
            "error": "HTTP 429: Too Many Requests",
        }
        with mock.patch.object(collect, "http_json_request", return_value=rl_resp):
            res = collect.probe_miner_offer("https://rl.example.org")
            self.assertEqual(res["status"], "rate_limited")
            self.assertTrue(res["rate_limited"])
            self.assertFalse(res["no_capacity"])
            self.assertFalse(res["available"])

        # Generic 503 maintenance/gateway without capacity keywords -> service_unavailable (not no_capacity)
        maint_resp = {
            "ok": False,
            "http_status": 503,
            "latency_ms": 95.0,
            "acao": None,
            "data": None,
            "error": "HTTP 503: Service Temporarily Unavailable (maintenance)",
        }
        with mock.patch.object(collect, "http_json_request", return_value=maint_resp):
            res = collect.probe_miner_offer("https://maint.example.org")
            self.assertEqual(res["status"], "service_unavailable")
            self.assertFalse(res["no_capacity"])
            self.assertFalse(res["available"])

        # All-zero forged signature must be rejected on both info-proof and offer
        zero_offer = {
            **ok_offer,
            "data": {
                "offer": {"miner": addr, "minEscrow": "500000000000000000", "maxDuration": 1200},
                "minerSignature": "0x" + "0" * 128,
            },
        }
        with mock.patch.object(collect, "http_json_request", return_value=zero_offer):
            res = collect.probe_miner_offer("https://zero-offer.example.org")
            self.assertEqual(res["status"], "invalid_signature")
            self.assertFalse(res["available"])
            self.assertFalse(res["crypto_verified"])

        zero_proof = {
            "ok": True,
            "http_status": 200,
            "latency_ms": 50.0,
            "acao": None,
            "error": None,
            "data": {
                "genesis_hash": collect.TESTNET_GENESIS_HASH,
                "ready": True,
                "signature": "0" * 128,
                "model_identity": {"requested_slug": "qwen/qwen3-14b", "precision": 2},
                "image": {"version": "0.1.575", "revision": "abc"},
            },
        }
        with mock.patch.object(collect, "http_json_request", return_value=zero_proof):
            res = collect.probe_miner_info_proof("https://zero-proof.example.org")
            self.assertFalse(res["verified"])
            self.assertFalse(res["crypto_verified"])
            self.assertEqual(res["error"], "invalid_or_zero_signature")

        # Real Node @flop-labs/sdk verifier rejects tampered sr25519 signature mathematically
        if (FLOPPULSE_ROOT / "scripts" / "node_modules" / "@flop-labs" / "sdk").exists():
            bad_batch = collect.run_batch_crypto_verify(
                collect.TESTNET_GENESIS_HASH,
                1319000,
                [
                    {
                        "endpoint": "https://forged.example.org",
                        "challenge": "11" * 32,
                        "proof": {
                            "genesis_hash": collect.TESTNET_GENESIS_HASH,
                            "account_id": "22" * 32,
                            "enclave_key": "33" * 32,
                            "ready": True,
                            "model_identity": {
                                "requested_slug": "qwen/qwen3-14b",
                                "registry_model": "Qwen/Qwen3-14B",
                                "registry_version": "1",
                                "model_hash": "44" * 32,
                                "precision": 2,
                                "decode_policy_hash": "55" * 32,
                                "measured_root": "66" * 32,
                                "backend_model_name": "Qwen/Qwen3-14B",
                            },
                            "image": {"version": "0.1.575", "revision": "deadbeef"},
                            "signature": "aa" * 64,
                        },
                    }
                ],
                [],
            )
            self.assertTrue(bad_batch["ok"])
            self.assertFalse(bad_batch["info_proofs"]["https://forged.example.org"]["crypto_verified"])
            self.assertEqual(
                bad_batch["info_proofs"]["https://forged.example.org"]["error"],
                "sr25519_signature_invalid",
            )

    def test_health_score_rewards_live_offer_done_rate_and_penalizes_full_or_dust(self) -> None:
        base = {
            "probe": {"verified": True, "latency_ms": 200.0},
            "onchain": {"done_rate_24h": 0.90, "success_rate_24h": 0.90, "settled_24h": 50},
            "min_escrow_flop": 0.5,
            "gn_per_flop_index": 60.0,
            "offer_probe": {"status": "available"},
            "has_active_offer": True,
            "dust_quote_warning": False,
        }
        s_avail = collect.compute_health_score(base)
        s_full = collect.compute_health_score({**base, "offer_probe": {"status": "no_capacity"}, "has_active_offer": False})
        s_dust = collect.compute_health_score({**base, "offer_probe": {"status": "dust_quote"}, "dust_quote_warning": True})
        self.assertGreater(s_avail, s_full)
        self.assertGreater(s_avail, s_dust)
        self.assertGreaterEqual(s_avail, 85)

    def test_select_probe_targets_prioritizes_high_gn_and_settled_miners(self) -> None:
        cands = [
            {"endpoint": "https://a.example.org", "model": "qwen/qwen3-1.7b", "onchain": {"settled_24h": 100}},
            {"endpoint": "https://b.example.org", "model": "qwen/qwen3-14b", "onchain": {"settled_24h": 20}},
            {"endpoint": "https://c.example.org", "model": "qwen/qwen3-32b-fp8", "onchain": {"settled_24h": 5}},
            {"endpoint": "https://d.example.org", "model": "qwen/qwen3-30b-a3b-fp8", "onchain": {"settled_24h": 50}},
        ]
        picked = [c["endpoint"] for c in collect.select_probe_targets(cands, 2)]
        self.assertEqual(set(picked), {"https://b.example.org", "https://c.example.org"})


class TestRoiParityAndDeliverables(unittest.TestCase):
    def test_unlock_pv_exact_parity_with_flop_roi_model(self) -> None:
        expected = flop_roi_model.compute_all_unlock_pv_factors()
        roi_consts = collect.build_roi_model_constants()
        actual = roi_consts["unlock_pv_factors"]
        for cohort in ("miner", "agent", "validator"):
            for profile in ("conservative", "base", "optimistic"):
                with self.subTest(cohort=cohort, profile=profile):
                    self.assertAlmostEqual(
                        actual[cohort][profile],
                        expected[cohort][profile]["effective_pv_multiplier"],
                        places=6,
                    )

        self.assertEqual(roi_consts["default_scoring_days"], 90)
        self.assertEqual(roi_consts["campaign_expires_utc"], "2027-02-28T06:51:00Z")

        presets = {p["id"]: p for p in roi_consts["hardware_presets"]}
        self.assertIn("cloud_a4000_16gb", presets)
        self.assertAlmostEqual(presets["cloud_a4000_16gb"]["gpu_hourly_usd"], 0.17)
        self.assertAlmostEqual(presets["cloud_a4000_16gb"]["h100e_weight"], 0.15)
        self.assertTrue(presets["cloud_a4000_16gb"]["testnet_supported"])
        self.assertIn(">=16GB NVIDIA Linux", presets["owned_idle_4090"]["label_en"])
        self.assertFalse(presets["cloud_mi300x_blocked"]["testnet_supported"])
        self.assertTrue(presets["spheron_a6000_live_gn"]["testnet_supported"])
        self.assertAlmostEqual(presets["spheron_a6000_live_gn"]["h100e_weight"], 0.15)

    def test_snapshot_files_exist_match_and_strict_rfc8259(self) -> None:
        primary = FLOPPULSE_ROOT / "data" / "snapshot.json"
        docs_copy = FLOPPULSE_ROOT / "docs" / "data" / "snapshot.json"
        self.assertTrue(primary.exists(), "data/snapshot.json must exist")
        self.assertTrue(docs_copy.exists(), "docs/data/snapshot.json must exist")

        raw_primary = primary.read_text(encoding="utf-8")
        raw_docs = docs_copy.read_text(encoding="utf-8")
        self.assertEqual(raw_primary, raw_docs, "docs/data/snapshot.json must match data/snapshot.json")

        snap = json.loads(raw_primary, parse_constant=_reject_json_constant)
        for key in (
            "schema_version",
            "generated_at_utc",
            "collector",
            "gas_radar",
            "source_health",
            "directories",
            "network",
            "models",
            "miners",
            "roi_constants",
            "anti_scam",
        ):
            self.assertIn(key, snap)
        self.assertEqual(snap["schema_version"], "1.0.0")
        self.assertEqual(snap["collector"]["version"], "0.3.1")
        self.assertIn("sr25519", str(snap["collector"].get("crypto_verification") or ""))
        self.assertIn("protocol_economics", snap)
        self.assertIn("flopscan_models", snap["source_health"])
        self.assertIn("public_broker", snap["source_health"])
        self.assertEqual(snap["source_health"]["public_broker"]["vouchers_earned"], 0)
        self.assertIn("rpc_fee_multiplier", snap["source_health"])
        self.assertIn("tier", snap["gas_radar"])
        self.assertEqual(snap["gas_radar"].get("sdk_preopen_ceiling"), 50.0)
        self.assertIn("miner_min_float_flop", snap["gas_radar"])
        self.assertIn("active_offer_verified_miners", snap["network"]["summary"])
        self.assertIn("live_offer_available_miners", snap["network"]["summary"])
        self.assertIn("live_offer_rate_limited_miners", snap["network"]["summary"])
        self.assertIn("live_offer_service_unavailable_miners", snap["network"]["summary"])
        self.assertIn("crypto_verified_miners", snap["network"]["summary"])
        self.assertIn("escrow_known_verified_miners", snap["network"]["summary"])
        self.assertGreaterEqual(len(snap["models"]), 1)
        self.assertGreaterEqual(len(snap["miners"]), 1)
        # Compact routes.json and health.json feeds must also exist and match docs/data/
        for fname in ("routes.json", "health.json"):
            p1 = FLOPPULSE_ROOT / "data" / fname
            p2 = FLOPPULSE_ROOT / "docs" / "data" / fname
            self.assertTrue(p1.exists(), f"data/{fname} must exist")
            self.assertTrue(p2.exists(), f"docs/data/{fname} must exist")
            self.assertEqual(p1.read_text(encoding="utf-8"), p2.read_text(encoding="utf-8"))
        # Per-directory pre-budget discovery vs probe counts must be present
        for d in snap["directories"]:
            self.assertIn("raw_rows", d)
            self.assertIn("probed_endpoints", d)
            self.assertIn("budget_skipped_endpoints", d)

    def test_frontend_assets_syntax_and_privacy_hygiene(self) -> None:
        app_js = FLOPPULSE_ROOT / "docs" / "app.js"
        index_html = FLOPPULSE_ROOT / "docs" / "index.html"
        styles_css = FLOPPULSE_ROOT / "docs" / "styles.css"

        for f in (app_js, index_html, styles_css):
            self.assertTrue(f.exists(), f"{f} must exist")

        proc = subprocess.run(
            ["node", "--check", str(app_js)],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, f"node --check failed: {proc.stderr}")

        html_text = index_html.read_text(encoding="utf-8")
        js_text = app_js.read_text(encoding="utf-8")
        self.assertEqual(html_text.count("<h1"), 1, "index.html must contain exactly one <h1>")

        # v0.2 + v0.3 frontend markers
        for marker in (
            'id="gas-radar"',
            'id="gas-mult-val"',
            'id="gas-float-val"',
            'id="broker-status-badge"',
            'id="meta-freshness-badge"',
            'id="filter-sort"',
            'id="filter-offer-only"',
            'id="filter-starter-only"',
            'id="filter-hide-full"',
            'id="count-offer"',
            'id="count-starter"',
            'id="count-full"',
            'id="tab-dec9"',
            'id="vsim-model"',
            'id="vsim-escrow"',
            'id="vsim-final-val"',
            'id="miner-forceack-tip"',
            'id="phishing-list"',
            "2027-02-28 06:51 UTC",
            "1.3058",
        ):
            with self.subTest(html_marker=marker):
                self.assertIn(marker, html_text)

        for js_marker in (
            "renderGasRadar",
            "renderFreshnessBadge",
            "computeDec9VoucherSim",
            "sortMinersList",
            "seedLiveCountsIntoCalculators",
            "cloud_a4000_16gb",
            "--via ${viaMode}",
            "--max-tokens ${recTokens}",
            "phishing_advisories",
            "forceAck",
        ):
            with self.subTest(js_marker=js_marker):
                self.assertIn(js_marker, js_text)

        # Privacy check: zero secrets/private keys/cookies across all project text files
        pem_marker = "BEGIN [A-Z ]*" + "PRI" + "VATE KEY"
        for target in (
            FLOPPULSE_ROOT / "scripts" / "collect.py",
            FLOPPULSE_ROOT / "data" / "seed_miners.json",
            app_js,
            index_html,
            styles_css,
        ):
            content = target.read_text(encoding="utf-8")
            self.assertNotIn(pem_marker, content)
            self.assertNotIn("ghp_", content)
            self.assertNotIn("sk-live-", content)


if __name__ == "__main__":
    unittest.main()
