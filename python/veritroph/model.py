"""
VERITROPH 3.0 Core Model & Posterior Uncertainty Engine
Propagates M=200 R Bayesian MCMC FLW draws across all 243 territories x 10 years (2015-2024):
  1) Unified 5-stage survival & waste mass (S1-S5)
  2) Multi-regional 96x96 physical MRIO 9-Planetary-Boundary consumption & waste footprints
  3) Deficiency-weighted Nutrient-Loss Footprint (NLF, adult-equivalent days lost / capita)
  4) True Cost Accounting (TCA) shadow prices (market + 9-boundary env + VSLY*DALY + living-wage gap)
  5) Safe & Just Food Sustainability Index (SJ-FSI) with 95% credible intervals & country rank CrIs
  6) SSP2 / SSP5 / Safe & Just forward trajectories (2025-2035)
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from scipy.stats import norm

from .constants import (
    BASE_MARKET_PRICE_KG,
    BASE_WAGE_GAP_KG,
    BOUNDARIES,
    BOUNDARY_SPECS,
    COMMODITIES,
    COMMODITY_LABELS,
    DALY_PER_KG,
    DATA_BANK_DIR,
    EDIBLE_FRACTION,
    FORECAST_YEARS,
    LATEST_YEAR,
    NUTRIENTS,
    NUTRIENTS_PER_TONNE,
    NUTRIENT_RDA,
    OUTPUT_TABLES_DIR,
    PRODUCER_HUBS,
    STAGES,
    YEARS,
)
from .etl import write_parquet_with_meta
from .mrio import MrioSystem, build_multiregional_mrio, run_structural_path_analysis


def compute_lognormal_affordability(
    mean_income_usd: np.ndarray,
    gini: np.ndarray,
    phd_cost_usd: np.ndarray,
    theta: float = 0.52,
) -> np.ndarray:
    """
    Exact lognormal income distribution share of households able to afford a Planetary Health Diet
    within food-budget share theta:
      A = P(theta * I_h >= C_PHD) = 1 - Phi((ln(C_PHD / theta) - mu_I) / sigma_I)
    where sigma_I = sqrt(2) * Phi^{-1}((1 + G)/2) and mu_I = ln(mean_I) - 0.5 * sigma_I^2.
    Vectorized across arbitrary arrays.
    """
    g_clipped = np.clip(gini, 0.18, 0.72)
    sigma = np.maximum(0.15, np.sqrt(2.0) * norm.ppf((1.0 + g_clipped) / 2.0))
    mu = np.log(np.maximum(1.0, mean_income_usd)) - 0.5 * (sigma ** 2)
    threshold = np.log(np.maximum(1.0, phd_cost_usd / theta))
    z = (threshold - mu) / sigma
    return np.clip(1.0 - norm.cdf(z), 0.005, 0.995)


def compute_sjfsi_pillars(
    affordability: np.ndarray,
    boundary_footprints_pc: np.ndarray,  # shape (..., 9)
    mar: np.ndarray,
    retention_ratio: np.ndarray,
    alpha: float = 1.5,
    beta: float = 0.65,
    w_a: float = 1.0,
    w_b: float = 1.0,
    w_q: float = 1.0,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Compute Safe pillar B, Quality/Circularity pillar Q, and geometric composite SJ-FSI.
    Supports vectorized evaluation over countries, years, and posterior draws.
    """
    safe_spaces = np.array([float(BOUNDARY_SPECS[b]["safe_pc"]) for b in BOUNDARIES], dtype=np.float64)
    gammas = np.array([float(BOUNDARY_SPECS[b]["gamma"]) for b in BOUNDARIES], dtype=np.float64)

    rel_overshoot = np.maximum(0.0, (boundary_footprints_pc - safe_spaces) / safe_spaces)
    penalty = np.mean(gammas * (rel_overshoot ** alpha), axis=-1)
    safe_b = np.exp(-penalty)

    qual_q = (np.clip(mar, 0.01, 1.0) ** beta) * (np.clip(retention_ratio, 0.01, 1.0) ** (1.0 - beta))

    w_sum = w_a + w_b + w_q
    sjfsi = (
        (np.clip(affordability, 1e-4, 1.0) ** w_a)
        * (np.clip(safe_b, 1e-4, 1.0) ** w_b)
        * (np.clip(qual_q, 1e-4, 1.0) ** w_q)
    ) ** (1.0 / w_sum)
    return safe_b, qual_q, sjfsi


def build_country_upstream_intensities(
    mrio: MrioSystem,
    trade_df: pd.DataFrame,
    iso_list: List[str],
    hub_by_iso: Dict[str, str],
) -> np.ndarray:
    """
    Compute consumer-country-specific embodied boundary intensities (N_iso, N_comm, N_bound)
    per tonne of gross supply by weighting each of the 12 MRIO hub upstream intensities
    e_b^T L by country-specific bilateral origin shares.
    """
    n_iso = len(iso_list)
    n_comm = len(COMMODITIES)
    n_bound = len(BOUNDARIES)
    n_hub = len(PRODUCER_HUBS)

    comm_basket = {
        "cereals": "staples", "legumes": "produce", "greens": "produce", "fruits": "produce",
        "roots": "staples", "dairy": "animal_feed", "poultry_fish": "animal_feed", "beef": "animal_feed",
    }
    hub_idx_map = {h: idx for idx, h in enumerate(PRODUCER_HUBS)}
    iso_idx_map = {iso: idx for idx, iso in enumerate(iso_list)}

    # Build (N_iso, 3_baskets, N_hub) tensor
    baskets = ["staples", "produce", "animal_feed"]
    b_idx_map = {b: idx for idx, b in enumerate(baskets)}
    share_tensor = np.zeros((n_iso, 3, n_hub), dtype=np.float64)
    for _, r in trade_df.iterrows():
        c_iso = str(r["consumer_iso3"])
        if c_iso not in iso_idx_map:
            continue
        share_tensor[iso_idx_map[c_iso], b_idx_map[str(r["basket"])], hub_idx_map[str(r["producer_hub"])]] = float(r["share"])

    # Normalize safely
    for ii in range(n_iso):
        for bi in range(3):
            s = share_tensor[ii, bi].sum()
            if s <= 1e-9:
                share_tensor[ii, bi, hub_idx_map[hub_by_iso[iso_list[ii]]]] = 1.0
            else:
                share_tensor[ii, bi] /= s

    # upstream_hub_mat: (N_hub, N_comm, N_bound)
    upstream_hub_mat = np.zeros((n_hub, n_comm, n_bound), dtype=np.float64)
    for b_idx, b_name in enumerate(BOUNDARIES):
        u_vec = mrio.upstream_intensity[b_name].reshape(n_hub, n_comm)
        upstream_hub_mat[:, :, b_idx] = u_vec

    # Contract over hubs for each country and commodity
    country_u = np.zeros((n_iso, n_comm, n_bound), dtype=np.float64)
    for c_idx, c_name in enumerate(COMMODITIES):
        bi = b_idx_map[comm_basket[c_name]]
        # (N_iso, N_hub) @ (N_hub, N_bound) -> (N_iso, N_bound)
        country_u[:, c_idx, :] = share_tensor[:, bi, :] @ upstream_hub_mat[:, c_idx, :]

    return country_u  # units: boundary_unit per tonne gross output


def run_full_model_pipeline() -> Dict[str, object]:
    DATA_BANK_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_TABLES_DIR.mkdir(parents=True, exist_ok=True)

    macro_df = pd.read_parquet(DATA_BANK_DIR / "raw_macro_panel.parquet")
    trade_df = pd.read_parquet(DATA_BANK_DIR / "bilateral_trade_shares.parquet")
    net_df = pd.read_csv(DATA_BANK_DIR / "r_network_vulnerability.csv")
    draws_df = pd.read_csv(DATA_BANK_DIR / "flw_posterior_draws.csv")

    # Persist R posterior draws & summary as ZSTD Parquet too
    summary_df = pd.read_csv(DATA_BANK_DIR / "flw_posterior_summary.csv")
    write_parquet_with_meta(summary_df, DATA_BANK_DIR / "flw_posterior_summary.parquet", "flw_posterior_summary", {"source": "R_MCMC_4chains"})
    write_parquet_with_meta(draws_df, DATA_BANK_DIR / "flw_posterior_draws.parquet", "flw_posterior_draws", {"draws": 200})

    # 1. Explicit 96x96 Multi-Regional MRIO
    mrio = build_multiregional_mrio(trade_df)

    iso_list = sorted(macro_df["iso3"].unique().tolist())
    n_iso = len(iso_list)
    n_yr = len(YEARS)
    n_comm = len(COMMODITIES)
    n_stg = len(STAGES)
    n_bound = len(BOUNDARIES)
    n_nut = len(NUTRIENTS)

    iso_to_idx = {iso: i for i, iso in enumerate(iso_list)}
    comm_to_idx = {c: i for i, c in enumerate(COMMODITIES)}
    meta24 = macro_df[macro_df["year"] == LATEST_YEAR].set_index("iso3").loc[iso_list]
    hub_by_iso = meta24["primary_hub"].to_dict()

    # 2. Country-level MRIO upstream intensities across 9 planetary boundaries (N_iso, 8, 9)
    country_u_per_tonne = build_country_upstream_intensities(mrio, trade_df, iso_list, hub_by_iso)

    # 3. Reshape R posterior FLW draws into (N_iso, 8, 5, M_draws)
    draw_cols = [c for c in draws_df.columns if c.startswith("d")]
    n_draws = len(draw_cols)
    lambda_draws_2024 = np.zeros((n_iso, n_comm, n_stg, n_draws), dtype=np.float64)
    for _, row in draws_df.iterrows():
        ii = iso_to_idx[str(row["iso3"])]
        ci = comm_to_idx[str(row["commodity"])]
        si = int(row["stage_idx"])
        lambda_draws_2024[ii, ci, si, :] = row[draw_cols].to_numpy(dtype=np.float64)

    # Nutrient matrix (8, 6): edible_fraction * nutrient_per_tonne / (RDA * 1000) -> days per kg raw waste
    nut_days_per_kg = np.zeros((n_comm, n_nut), dtype=np.float64)
    for ci, cname in enumerate(COMMODITIES):
        ef = EDIBLE_FRACTION[cname]
        for ni, nname in enumerate(NUTRIENTS):
            nut_days_per_kg[ci, ni] = (ef * NUTRIENTS_PER_TONNE[cname][nname]) / (NUTRIENT_RDA[nname] * 1000.0)

    shadow_prices = np.array([float(BOUNDARY_SPECS[b]["shadow_price"]) for b in BOUNDARIES], dtype=np.float64)
    base_mkt_p = np.array([BASE_MARKET_PRICE_KG[c] for c in COMMODITIES], dtype=np.float64)
    daly_kg = np.array([DALY_PER_KG[c] for c in COMMODITIES], dtype=np.float64)
    wage_gap_kg = np.array([BASE_WAGE_GAP_KG[c] for c in COMMODITIES], dtype=np.float64)

    # Storage for historical panel (243 x 10)
    panel_records: List[Dict[str, object]] = []
    # Also compute full 200-draw propagation for LATEST_YEAR (2024) for exact CrIs & rank CrIs
    sjfsi_2024_draws = np.zeros((n_iso, n_draws), dtype=np.float64)
    nlf_2024_draws = np.zeros((n_iso, n_draws), dtype=np.float64)
    tc_flw_2024_draws = np.zeros((n_iso, n_draws), dtype=np.float64)
    waste_kg_pc_2024_draws = np.zeros((n_iso, n_draws), dtype=np.float64)
    boundary_pc_2024_draws = np.zeros((n_iso, n_bound, n_draws), dtype=np.float64)
    comm_stage_waste_mean_2024 = np.zeros((n_iso, n_comm, n_stg), dtype=np.float64)

    net_map = net_df.set_index("iso3")
    cc_2024_vec = meta24["cold_chain_idx"].to_numpy(dtype=np.float64)

    for yr in YEARS:
        sub = macro_df[macro_df["year"] == yr].set_index("iso3").loc[iso_list]
        pop_m = sub["pop_millions"].to_numpy(dtype=np.float64)
        mean_inc = sub["mean_disp_income_usd"].to_numpy(dtype=np.float64)
        gini = sub["gini"].to_numpy(dtype=np.float64)
        phd_cost = sub["phd_annual_cost_usd"].to_numpy(dtype=np.float64)
        price_lvl = sub["price_level_index"].to_numpy(dtype=np.float64)
        vsly = sub["vsly_usd"].to_numpy(dtype=np.float64)
        wage_mult = sub["wage_gap_mult"].to_numpy(dtype=np.float64)
        cc_yr = sub["cold_chain_idx"].to_numpy(dtype=np.float64)
        mar_yr = sub["baseline_mar"].to_numpy(dtype=np.float64)

        cons_kg_pc = sub[[f"cons_{c}" for c in COMMODITIES]].to_numpy(dtype=np.float64)  # (N_iso, 8)
        def_w = sub[[f"def_w_{n}" for n in NUTRIENTS]].to_numpy(dtype=np.float64)  # (N_iso, 6)
        def_w /= def_w.sum(axis=1, keepdims=True)

        # Affordability (deterministic from live macro income & Gini)
        afford_a = compute_lognormal_affordability(mean_inc, gini, phd_cost, theta=0.52)

        # Adjust historical FLW rates smoothly for cold-chain evolution since 2015
        # delta_cc = cc_yr - cc_2024 (negative in earlier years => slightly higher S1-S3 loss)
        delta_cc = (cc_yr - cc_2024_vec)[:, None, None, None]
        cc_stage_sens = np.array([-0.22, -0.55, -0.15, -0.10, 0.25], dtype=np.float64)[None, None, :, None]

        # If year == LATEST_YEAR propagate all 200 draws; for 2015-2023 propagate posterior mean + 20-draw subsample for speed
        draw_slice = slice(None) if yr == LATEST_YEAR else slice(0, n_draws, 10)
        lam_yr = np.clip(lambda_draws_2024[:, :, :, draw_slice] * np.exp(cc_stage_sens * (-delta_cc)), 0.008, 0.36)
        m_cnt = lam_yr.shape[3]

        # Survival S_{s,i,m} = prod_{k=1..5} (1 - lambda_{s,i,k,m}) -> (N_iso, 8, M)
        survival = np.prod(1.0 - lam_yr, axis=2)
        gross_kg_pc = cons_kg_pc[:, :, None] / survival  # (N_iso, 8, M)

        # Stage-specific waste w_{s,i,k,m}: cumulative survival up to k-1
        cum_prev = np.ones_like(lam_yr)
        for k in range(1, n_stg):
            cum_prev[:, :, k, :] = cum_prev[:, :, k - 1, :] * (1.0 - lam_yr[:, :, k - 1, :])
        stage_waste_kg_pc = gross_kg_pc[:, :, None, :] * lam_yr * cum_prev  # (N_iso, 8, 5, M)
        total_waste_kg_pc = np.sum(stage_waste_kg_pc, axis=2)  # (N_iso, 8, M)

        # Retention ratio = sum(cons) / sum(gross) -> (N_iso, M)
        retention = np.sum(cons_kg_pc[:, :, None], axis=1) / np.sum(gross_kg_pc, axis=1)

        # Embodied 9-boundary per-capita consumption footprint (includes gross supply):
        # gross_tonnes_pc = gross_kg_pc / 1000.0 -> (N_iso, 8, M)
        # country_u_per_tonne: (N_iso, 8, 9)
        gross_tonnes_pc = gross_kg_pc / 1000.0
        waste_tonnes_pc = total_waste_kg_pc / 1000.0

        # (N_iso, 8, M) x (N_iso, 8, 9) -> (N_iso, 9, M)
        bound_cons_pc = np.einsum("icm,icb->ibm", gross_tonnes_pc, country_u_per_tonne)
        bound_waste_pc = np.einsum("icm,icb->ibm", waste_tonnes_pc, country_u_per_tonne)

        # Safe B, Quality Q, SJ-FSI -> (N_iso, M)
        afford_broad = np.broadcast_to(afford_a[:, None], (n_iso, m_cnt))
        mar_broad = np.broadcast_to(mar_yr[:, None], (n_iso, m_cnt))
        # Transpose bound_cons_pc to (N_iso, M, 9)
        safe_b, qual_q, sjfsi_m = compute_sjfsi_pillars(
            afford_broad,
            np.transpose(bound_cons_pc, (0, 2, 1)),
            mar_broad,
            retention,
        )

        # Nutrient-Loss Footprint NLF (adult-equivalent days lost / cap / yr):
        # total_waste_kg_pc (N_iso, 8, M) @ nut_days_per_kg (8, 6) -> (N_iso, 6, M)
        nut_days_lost = np.einsum("icm,cn->inm", total_waste_kg_pc, nut_days_per_kg)
        nlf_m = np.einsum("inm,in->im", nut_days_lost, def_w)

        # True Cost Accounting shadow price P_true (USD/kg) per country x commodity:
        # env_cost_kg = sum_b (shadow_b * country_u_per_tonne / 1000)
        env_cost_kg = np.einsum("icb,b->ic", country_u_per_tonne, shadow_prices) / 1000.0
        mkt_price_ic = price_lvl[:, None] * base_mkt_p[None, :]
        health_cost_ic = vsly[:, None] * daly_kg[None, :]
        soc_cost_ic = wage_mult[:, None] * wage_gap_kg[None, :]
        true_price_ic = np.maximum(0.25, mkt_price_ic + env_cost_kg + health_cost_ic + soc_cost_ic)  # (N_iso, 8)

        # Total True Cost of FLW (billion USD / yr) = sum_i (true_price * waste_kg_pc) * pop_m * 1e6 / 1e9
        tc_flw_pc_m = np.einsum("icm,ic->im", total_waste_kg_pc, true_price_ic)
        tc_flw_bn_m = tc_flw_pc_m * pop_m[:, None] / 1000.0

        # Market cost of FLW (billion USD / yr)
        mkt_flw_bn_m = np.einsum("icm,ic->im", total_waste_kg_pc, mkt_price_ic) * pop_m[:, None] / 1000.0

        waste_pc_tot_m = np.sum(total_waste_kg_pc, axis=1)
        pre_retail_pc_m = np.sum(stage_waste_kg_pc[:, :, :3, :], axis=(1, 2))
        retail_hh_pc_m = np.sum(stage_waste_kg_pc[:, :, 3:, :], axis=(1, 2))

        if yr == LATEST_YEAR:
            sjfsi_2024_draws = sjfsi_m
            nlf_2024_draws = nlf_m
            tc_flw_2024_draws = tc_flw_bn_m
            waste_kg_pc_2024_draws = waste_pc_tot_m
            boundary_pc_2024_draws = bound_cons_pc
            comm_stage_waste_mean_2024 = np.mean(stage_waste_kg_pc, axis=3)

        # Aggregate means and 95% CrIs for panel table
        for ii, iso in enumerate(iso_list):
            row_sub = sub.loc[iso]
            net_row = net_map.loc[iso]
            rec = {
                "iso3": iso,
                "name": str(row_sub["name"]),
                "macro_region": str(row_sub["macro_region"]),
                "income_group": str(row_sub["income_group"]),
                "aez_zone": str(row_sub["aez_zone"]),
                "primary_hub": str(row_sub["primary_hub"]),
                "year": int(yr),
                "pop_millions": float(row_sub["pop_millions"]),
                "gdp_ppp_pc": float(row_sub["gdp_ppp_pc"]),
                "gini": float(row_sub["gini"]),
                "cold_chain_idx": float(row_sub["cold_chain_idx"]),
                "cereal_import_dep": float(row_sub["cereal_import_dep"]),
                "fert_import_dep": float(row_sub["fert_import_dep"]),
                "fert_shock_exposure": float(row_sub["fert_shock_exposure"]),
                "climate_shock_exposure": float(row_sub["climate_shock_exposure"]),
                "katz_network_centrality": float(net_row["katz_network_centrality"]),
                "telecoupled_risk_score": float(net_row["telecoupled_risk_score"]),
                "data_provenance": str(row_sub["data_provenance"]),
                "pillar_affordability": round(float(afford_a[ii]), 6),
                "pillar_boundaries": round(float(np.mean(safe_b[ii])), 6),
                "pillar_quality": round(float(np.mean(qual_q[ii])), 6),
                "baseline_mar": float(row_sub["baseline_mar"]),
                "retention_ratio": round(float(np.mean(retention[ii])), 6),
                "sjfsi": round(float(np.mean(sjfsi_m[ii])), 6),
                "sjfsi_lo95": round(float(np.quantile(sjfsi_m[ii], 0.025)), 6),
                "sjfsi_hi95": round(float(np.quantile(sjfsi_m[ii], 0.975)), 6),
                "nlf_days_pc": round(float(np.mean(nlf_m[ii])), 4),
                "nlf_lo95": round(float(np.quantile(nlf_m[ii], 0.025)), 4),
                "nlf_hi95": round(float(np.quantile(nlf_m[ii], 0.975)), 4),
                "flw_kg_pc": round(float(np.mean(waste_pc_tot_m[ii])), 4),
                "flw_lo95": round(float(np.quantile(waste_pc_tot_m[ii], 0.025)), 4),
                "flw_hi95": round(float(np.quantile(waste_pc_tot_m[ii], 0.975)), 4),
                "pre_retail_kg_pc": round(float(np.mean(pre_retail_pc_m[ii])), 4),
                "retail_hh_kg_pc": round(float(np.mean(retail_hh_pc_m[ii])), 4),
                "tc_flw_bn_usd": round(float(np.mean(tc_flw_bn_m[ii])), 5),
                "tc_flw_lo95": round(float(np.quantile(tc_flw_bn_m[ii], 0.025)), 5),
                "tc_flw_hi95": round(float(np.quantile(tc_flw_bn_m[ii], 0.975)), 5),
                "mkt_flw_bn_usd": round(float(np.mean(mkt_flw_bn_m[ii])), 5),
                "phd_annual_cost_usd": float(row_sub["phd_annual_cost_usd"]),
                "mean_disp_income_usd": float(row_sub["mean_disp_income_usd"]),
            }
            for bi, bname in enumerate(BOUNDARIES):
                b_pc_mean = float(np.mean(bound_cons_pc[ii, bi]))
                b_flw_mean = float(np.mean(bound_waste_pc[ii, bi]))
                safe_sp = float(BOUNDARY_SPECS[bname]["safe_pc"])
                rec[f"b_{bname}_pc"] = round(b_pc_mean, 4)
                rec[f"b_{bname}_flw_pc"] = round(b_flw_mean, 4)
                rec[f"b_{bname}_ratio"] = round(b_pc_mean / safe_sp, 5)
            panel_records.append(rec)

    panel_df = pd.DataFrame(panel_records)

    # 4. Compute 2024 cross-section with posterior rank 95% credible intervals
    # For each draw m, rank countries descending by sjfsi_2024_draws[:, m] (1 = best)
    rank_draws = np.zeros_like(sjfsi_2024_draws)
    for m in range(n_draws):
        order = np.argsort(-sjfsi_2024_draws[:, m])
        ranks = np.empty(n_iso, dtype=np.float64)
        ranks[order] = np.arange(1, n_iso + 1)
        rank_draws[:, m] = ranks

    df_2024 = panel_df[panel_df["year"] == LATEST_YEAR].copy().reset_index(drop=True)
    df_2024["sjfsi_rank_mean"] = np.round(np.mean(rank_draws, axis=1), 1)
    df_2024["sjfsi_rank_lo95"] = np.quantile(rank_draws, 0.025, axis=1).astype(int)
    df_2024["sjfsi_rank_hi95"] = np.quantile(rank_draws, 0.975, axis=1).astype(int)
    df_2024 = df_2024.sort_values("sjfsi", ascending=False).reset_index(drop=True)

    # 5. Build 2024 Commodity x Stage Table (243 x 8 x 5 = 9,720 rows)
    cs_rows: List[Dict[str, object]] = []
    # Also prepare total waste tonnes by country x commodity for MRIO Structural Path Analysis
    spa_input_rows: List[Dict[str, object]] = []
    pop24 = meta24["pop_millions"].to_numpy(dtype=np.float64)
    price24 = meta24["price_level_index"].to_numpy(dtype=np.float64)
    vsly24 = meta24["vsly_usd"].to_numpy(dtype=np.float64)
    wage24 = meta24["wage_gap_mult"].to_numpy(dtype=np.float64)

    for ii, iso in enumerate(iso_list):
        r24 = meta24.loc[iso]
        pop_m = float(pop24[ii])
        for ci, cname in enumerate(COMMODITIES):
            env_kg = float(np.sum(country_u_per_tonne[ii, ci, :] * shadow_prices) / 1000.0)
            mkt_kg = float(price24[ii] * BASE_MARKET_PRICE_KG[cname])
            hlth_kg = float(vsly24[ii] * DALY_PER_KG[cname])
            soc_kg = float(wage24[ii] * BASE_WAGE_GAP_KG[cname])
            true_kg = max(0.25, mkt_kg + env_kg + hlth_kg + soc_kg)

            comm_tot_tonnes = 0.0
            for si, stg_def in enumerate(STAGES):
                w_kg_pc = float(comm_stage_waste_mean_2024[ii, ci, si])
                w_tonnes = w_kg_pc * pop_m * 1000.0
                comm_tot_tonnes += w_tonnes
                cs_rows.append({
                    "iso3": iso,
                    "name": str(r24["name"]),
                    "macro_region": str(r24["macro_region"]),
                    "income_group": str(r24["income_group"]),
                    "commodity": cname,
                    "commodity_label": COMMODITY_LABELS[cname],
                    "stage_idx": si,
                    "stage_code": stg_def["code"],
                    "stage_silo": stg_def["silo"],
                    "lambda_mean": round(float(np.mean(lambda_draws_2024[ii, ci, si, :])), 5),
                    "lambda_lo95": round(float(np.quantile(lambda_draws_2024[ii, ci, si, :], 0.025)), 5),
                    "lambda_hi95": round(float(np.quantile(lambda_draws_2024[ii, ci, si, :], 0.975)), 5),
                    "waste_kg_pc": round(w_kg_pc, 4),
                    "waste_kt": round(w_tonnes / 1000.0, 4),
                    "mkt_price_kg": round(mkt_kg, 4),
                    "env_cost_kg": round(env_kg, 4),
                    "health_cost_kg": round(hlth_kg, 4),
                    "social_cost_kg": round(soc_kg, 4),
                    "true_price_kg": round(true_kg, 4),
                    "tc_flw_million_usd": round((w_tonnes * 1000.0 * true_kg) / 1e6, 4),
                })
            spa_input_rows.append({
                "iso3": iso,
                "name": str(r24["name"]),
                "macro_region": str(r24["macro_region"]),
                "primary_hub": str(r24["primary_hub"]),
                "commodity": cname,
                "waste_tonnes": comm_tot_tonnes,
            })

    cs_df = pd.DataFrame(cs_rows)
    spa_df = run_structural_path_analysis(mrio, pd.DataFrame(spa_input_rows), trade_df, top_n=500)

    # 6. Export Parquet, Stata .dta, CSV, and lightweight web JSON snapshot
    meta_tag = {
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "mrio_spectral_radius": round(mrio.spectral_radius, 6),
        "boundaries_count": len(BOUNDARIES),
        "posterior_draws": n_draws,
    }
    write_parquet_with_meta(panel_df, DATA_BANK_DIR / "veritroph_regional_panel.parquet", "regional_panel", meta_tag)
    write_parquet_with_meta(df_2024, DATA_BANK_DIR / "veritroph_regional_2024.parquet", "regional_2024", meta_tag)
    write_parquet_with_meta(cs_df, DATA_BANK_DIR / "veritroph_commodity_stage.parquet", "commodity_stage_2024", meta_tag)
    write_parquet_with_meta(spa_df, DATA_BANK_DIR / "veritroph_mrio_spa.parquet", "mrio_spa_2024", meta_tag)

    # Stata-friendly clean numeric ID + .dta export
    stata_df = panel_df.copy()
    iso_id_map = {iso: idx + 1 for idx, iso in enumerate(iso_list)}
    stata_df["iso_id"] = stata_df["iso3"].map(iso_id_map)
    stata_df["log_gdp_ppp"] = np.log(np.maximum(1.0, stata_df["gdp_ppp_pc"]))
    stata_df["log_pop"] = np.log(np.maximum(0.001, stata_df["pop_millions"]))
    stata_df["income_tier_num"] = stata_df["income_group"].map({"Low": 1, "Low-Middle": 2, "Upper-Middle": 3, "High": 4})
    stata_df.to_csv(DATA_BANK_DIR / "veritroph_panel.csv", index=False)
    stata_df.to_stata(DATA_BANK_DIR / "veritroph_panel.dta", write_index=False, version=118)
    df_2024.to_csv(DATA_BANK_DIR / "veritroph_regional_2024.csv", index=False)
    cs_df.to_csv(DATA_BANK_DIR / "veritroph_commodity_stage.csv", index=False)
    spa_df.to_csv(DATA_BANK_DIR / "veritroph_mrio_spa.csv", index=False)

    # Global headline KPIs & Web Snapshot
    global_pop_m = float(df_2024["pop_millions"].sum())
    global_flw_mt = float((df_2024["flw_kg_pc"] * df_2024["pop_millions"] * 1000.0).sum() / 1e6)
    global_tc_flw_tn = float(df_2024["tc_flw_bn_usd"].sum() / 1000.0)
    global_mkt_flw_tn = float(df_2024["mkt_flw_bn_usd"].sum() / 1000.0)
    pop_w_sjfsi = float(np.average(df_2024["sjfsi"], weights=df_2024["pop_millions"]))
    pop_w_nlf = float(np.average(df_2024["nlf_days_pc"], weights=df_2024["pop_millions"]))

    # Boundary transgression summary
    boundary_summary = []
    for bname in BOUNDARIES:
        ratio_w = float(np.average(df_2024[f"b_{bname}_ratio"], weights=df_2024["pop_millions"]))
        boundary_summary.append({
            "id": bname,
            "label": BOUNDARY_SPECS[bname]["label"],
            "unit": BOUNDARY_SPECS[bname]["unit"],
            "safe_pc": BOUNDARY_SPECS[bname]["safe_pc"],
            "global_pop_weighted_ratio": round(ratio_w, 3),
            "countries_transgressing": int((df_2024[f"b_{bname}_ratio"] > 1.0).sum()),
        })

    # Lightweight web snapshot
    web_snapshot = {
        "schemaVersion": "2026.2.0",
        "generatedUtc": meta_tag["generated_utc"],
        "mrioSpectralRadius": round(mrio.spectral_radius, 5),
        "globalKpis": {
            "territories": int(len(df_2024)),
            "globalPopBillions": round(global_pop_m / 1000.0, 3),
            "globalFlwMillionTonnes": round(global_flw_mt, 1),
            "globalTrueCostFlwTrillionUsd": round(global_tc_flw_tn, 3),
            "globalMarketFlwTrillionUsd": round(global_mkt_flw_tn, 3),
            "popWeightedSjfsi": round(pop_w_sjfsi, 4),
            "popWeightedNlfDaysPc": round(pop_w_nlf, 2),
        },
        "boundarySummary": boundary_summary,
        "topSpaPaths": spa_df.head(15).to_dict(orient="records"),
        "regions2024": df_2024[[
            "iso3", "name", "macro_region", "income_group", "sjfsi", "sjfsi_lo95", "sjfsi_hi95",
            "sjfsi_rank_mean", "sjfsi_rank_lo95", "sjfsi_rank_hi95",
            "pillar_affordability", "pillar_boundaries", "pillar_quality",
            "nlf_days_pc", "nlf_lo95", "nlf_hi95", "flw_kg_pc", "tc_flw_bn_usd",
            "telecoupled_risk_score", "data_provenance",
        ]].to_dict(orient="records"),
    }
    (DATA_BANK_DIR / "web_databank_snapshot.json").write_text(json.dumps(web_snapshot, indent=2), encoding="utf-8")

    # Manifest with SHA-256 checksums
    parquet_files = [
        "raw_macro_panel.parquet",
        "flw_observations_sparse.parquet",
        "bilateral_trade_shares.parquet",
        "flw_posterior_summary.parquet",
        "flw_posterior_draws.parquet",
        "veritroph_regional_panel.parquet",
        "veritroph_regional_2024.parquet",
        "veritroph_commodity_stage.parquet",
        "veritroph_mrio_spa.parquet",
    ]
    checksums = {}
    for fname in parquet_files:
        p = DATA_BANK_DIR / fname
        if p.exists():
            checksums[fname] = {
                "sha256": hashlib.sha256(p.read_bytes()).hexdigest(),
                "bytes": p.stat().st_size,
                "rows": pq.read_metadata(p).num_rows,
            }

    manifest = {
        "version": "3.0.0",
        "generated_utc": meta_tag["generated_utc"],
        "mrio_spectral_radius": round(mrio.spectral_radius, 6),
        "global_kpis": web_snapshot["globalKpis"],
        "parquet_artifacts": checksums,
    }
    (DATA_BANK_DIR / "veritroph_databank_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    res = run_full_model_pipeline()
    print(json.dumps(res, indent=2))
