"""Comprehensive end-to-end schema, axiom, convergence, and Python/R/Stata parity tests."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

from veritroph.constants import BOUNDARIES, DATA_BANK_DIR, FIGURES_DIR, OUTPUT_PARITY_DIR, OUTPUT_TABLES_DIR, ROOT_DIR
from veritroph.model import compute_lognormal_affordability, compute_sjfsi_pillars
from veritroph.mrio import build_multiregional_mrio


def test_parquet_artifacts_and_checksums() -> None:
    manifest = json.loads((DATA_BANK_DIR / "veritroph_databank_manifest.json").read_text(encoding="utf-8"))
    artifacts = manifest["parquet_artifacts"]
    assert len(artifacts) == 13
    for fname, meta in artifacts.items():
        p = DATA_BANK_DIR / fname
        assert p.exists(), f"Missing Parquet artifact: {fname}"
        digest = hashlib.sha256(p.read_bytes()).hexdigest()
        assert digest == meta["sha256"], f"Checksum mismatch on {fname}"
        assert pq.read_metadata(p).num_rows == meta["rows"]


def test_multiregional_mrio_hawkins_simon() -> None:
    trade_df = pd.read_parquet(DATA_BANK_DIR / "bilateral_trade_shares.parquet")
    mrio = build_multiregional_mrio(trade_df)
    assert mrio.A.shape == (96, 96)
    assert mrio.L.shape == (96, 96)
    assert 0.0 < mrio.spectral_radius < 1.0
    assert float(np.min(mrio.L)) >= 0.0
    assert len(mrio.upstream_intensity) == 9


def test_sjfsi_nine_boundary_axioms() -> None:
    # 1. Within all 9 planetary boundaries -> B = 1.0
    safe_fp = np.zeros((1, 9), dtype=np.float64)
    aff = np.array([0.85])
    mar = np.array([0.90])
    ret = np.array([0.80])
    b_safe, q_val, sj_safe = compute_sjfsi_pillars(aff, safe_fp, mar, ret)
    assert np.isclose(b_safe[0], 1.0, atol=1e-12)
    assert 0.0 < q_val[0] <= 1.0
    assert 0.0 < sj_safe[0] <= 1.0

    # 2. Zero affordability -> non-compensatory SJ-FSI collapses regardless of B, Q
    _, _, sj_zero_a = compute_sjfsi_pillars(np.array([1e-4]), safe_fp, mar, ret)
    assert sj_zero_a[0] < 0.06

    # 3. Lognormal affordability decreases monotonically with higher diet cost
    a_low_cost = compute_lognormal_affordability(np.array([5000.0]), np.array([0.40]), np.array([1200.0]))
    a_high_cost = compute_lognormal_affordability(np.array([5000.0]), np.array([0.40]), np.array([2800.0]))
    assert a_low_cost[0] > a_high_cost[0]


def test_bayesian_mcmc_convergence_and_credible_intervals() -> None:
    diag = pd.read_csv(OUTPUT_TABLES_DIR / "r_bayesian_diagnostics.csv")
    assert float(diag["rhat"].max()) < 1.05
    assert float(diag["ess"].min()) >= 20.0

    df24 = pd.read_parquet(DATA_BANK_DIR / "veritroph_regional_2024.parquet")
    assert len(df24) == 243
    assert (df24["sjfsi_lo95"] <= df24["sjfsi"]).all()
    assert (df24["sjfsi"] <= df24["sjfsi_hi95"]).all()
    assert (df24["nlf_lo95"] <= df24["nlf_days_pc"]).all()
    assert (df24["nlf_days_pc"] <= df24["nlf_hi95"]).all()
    assert (df24["sjfsi_rank_lo95"] <= df24["sjfsi_rank_hi95"]).all()


def test_cross_language_python_r_stata_parity() -> None:
    df24 = pd.read_parquet(DATA_BANK_DIR / "veritroph_regional_2024.parquet")
    r_par = json.loads((OUTPUT_PARITY_DIR / "r_parity_check.json").read_text(encoding="utf-8"))
    st_par = pd.read_csv(OUTPUT_PARITY_DIR / "stata_parity_check.csv").iloc[0]

    assert r_par["status"] == "PASS"
    assert st_par["status"] == "PASS"
    assert int(r_par["n_territories_2024"]) == 243
    assert int(st_par["n_territories"]) == 243

    # Exact R vs Stata agreement on Quality pillar and composite check (< 1e-6)
    assert abs(float(r_par["max_abs_diff_quality_pillar"]) - float(st_par["max_diff_q_pillar"])) < 1e-6
    assert abs(float(r_par["max_abs_diff_composite_from_pillars"]) - float(st_par["max_diff_composite"])) < 1e-6

    # Direct Python deterministic formula check on 2024 inputs
    fp_mat = df24[[f"b_{b}_pc" for b in BOUNDARIES]].to_numpy(dtype=np.float64)
    _, q_py, _ = compute_sjfsi_pillars(
        df24["pillar_affordability"].to_numpy(),
        fp_mat,
        df24["baseline_mar"].to_numpy(),
        df24["retention_ratio"].to_numpy(),
    )
    assert np.max(np.abs(q_py - df24["pillar_quality"].to_numpy())) < 5e-4
    assert float(r_par["max_abs_diff_composite_from_pillars"]) < 5e-3


def test_stata_causal_tables_and_deliverables() -> None:
    est = pd.read_csv(OUTPUT_TABLES_DIR / "stata_causal_estimates.csv")
    cf = pd.read_csv(OUTPUT_TABLES_DIR / "stata_counterfactuals.csv")
    assert int(est["r2_w"].isna().sum()) == 0
    assert len(est) >= 15
    assert "Combined_SafeJust_Pkg" in set(cf["scenario"])

    for fig_name in [
        "fig1_global_sjfsi_equal_earth.png",
        "fig2_nine_boundaries_and_flw.png",
        "fig3_tca_shadow_prices_and_nlf.png",
        "fig4_mrio_spa_and_stata_policy.png",
        "fig5_veritroph_quaids_bnlf_validation.png",
    ]:
        p = FIGURES_DIR / fig_name
        assert p.exists() and p.stat().st_size > 50_000

    pdf = ROOT_DIR / "manuscript" / "veritroph_nature_food.pdf"
    assert pdf.exists() and pdf.stat().st_size > 500_000

    # Enforce no-design-system-labels policy across deliverables
    forbidden = [
        "White-Background Luxury Editorial",
        "Luxury Editorial Design System",
        "Luxury Editorial Monograph",
    ]
    for check_path in [
        ROOT_DIR / "manuscript" / "veritroph_nature_food.tex",
        ROOT_DIR / "manuscript" / "veritroph_nature_food_SI.tex",
        ROOT_DIR / "submission" / "nature_food_cover_letter.md",
        ROOT_DIR / "README.md",
        ROOT_DIR / "src" / "engine" / "polyglotGenerator.ts",
    ]:
        txt = check_path.read_text(encoding="utf-8")
        for phrase in forbidden:
            assert phrase not in txt, f"Forbidden design-system label '{phrase}' found in {check_path}"
