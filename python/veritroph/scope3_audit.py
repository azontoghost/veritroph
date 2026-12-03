"""
VERITROPH 3.0 — Corporate & Municipal Scope-3 Procurement Audit Engine
Evaluates any supply-chain procurement manifest against the 96x96 bilateral
MRIO Leontief inverse across all 9 planetary boundaries and living-wage TCA gaps,
returning a graded Audit Certificate ('A' through 'F') and actionable abatement levers.
"""

from __future__ import annotations

from typing import Dict, List

import numpy as np
import pandas as pd

from .constants import (
    BASE_MARKET_PRICE_KG,
    BASE_WAGE_GAP_KG,
    BOUNDARIES,
    BOUNDARY_SPECS,
    COMMODITIES,
    DALY_PER_KG,
    DATA_BANK_DIR,
    HUB_LABELS,
    PRODUCER_HUBS,
)
from .mrio import MrioSystem, build_multiregional_mrio


def evaluate_scope3_manifest(
    items: List[Dict[str, object]],
    mrio: MrioSystem | None = None,
) -> Dict[str, object]:
    """
    items: list of {"origin_hub": str, "commodity": str, "tonnes": float, "loss_rate_pct"?: float}
    """
    if mrio is None:
        trade_df = pd.read_parquet(DATA_BANK_DIR / "bilateral_trade_shares.parquet")
        mrio = build_multiregional_mrio(trade_df)

    hub_idx = {h: i for i, h in enumerate(PRODUCER_HUBS)}
    comm_idx = {c: i for i, c in enumerate(COMMODITIES)}
    n_c = len(COMMODITIES)

    total_tonnes = 0.0
    total_mkt_usd = 0.0
    total_env_usd = 0.0
    total_hlth_usd = 0.0
    total_soc_usd = 0.0
    boundary_totals: Dict[str, float] = {b: 0.0 for b in BOUNDARIES}
    line_details = []

    shadow_prices = {b: float(BOUNDARY_SPECS[b]["shadow_price"]) for b in BOUNDARIES}
    hub_wage_mult = {
        "USA": 0.45, "EU27": 0.32, "ANZ": 0.40, "BRA": 0.85, "CHN": 0.72,
        "UKR_BLK": 0.90, "SEA_HUB": 1.15, "LAC_OTH": 1.05, "MENA_HUB": 1.12,
        "IND": 1.38, "SSA_HUB": 1.62, "ROW": 1.15,
    }

    for item in items:
        hub = str(item.get("origin_hub", "ROW"))
        if hub not in hub_idx:
            hub = "ROW"
        comm = str(item.get("commodity", "cereals"))
        if comm not in comm_idx:
            comm = "cereals"
        tonnes = max(0.0, float(item.get("tonnes", 0.0)))
        loss_pct = float(item.get("loss_rate_pct", 18.0)) / 100.0
        gross_tonnes = tonnes / max(0.35, 1.0 - loss_pct)

        col = hub_idx[hub] * n_c + comm_idx[comm]
        env_cost_t = 0.0
        line_b = {}
        for b in BOUNDARIES:
            u_val = float(mrio.upstream_intensity[b][col])  # boundary_unit / tonne
            b_amt = u_val * gross_tonnes
            boundary_totals[b] += b_amt
            line_b[b] = round(b_amt, 2)
            env_cost_t += u_val * shadow_prices[b]

        mkt_usd = gross_tonnes * 1000.0 * BASE_MARKET_PRICE_KG[comm]
        env_usd = gross_tonnes * env_cost_t
        hlth_usd = gross_tonnes * 1000.0 * (95000.0 * DALY_PER_KG[comm])
        soc_usd = gross_tonnes * 1000.0 * BASE_WAGE_GAP_KG[comm] * hub_wage_mult.get(hub, 1.0)
        true_usd = max(mkt_usd * 0.25, mkt_usd + env_usd + hlth_usd + soc_usd)

        total_tonnes += gross_tonnes
        total_mkt_usd += mkt_usd
        total_env_usd += env_usd
        total_hlth_usd += hlth_usd
        total_soc_usd += soc_usd

        line_details.append({
            "origin_hub": hub,
            "origin_label": HUB_LABELS[hub],
            "commodity": comm,
            "net_tonnes": round(tonnes, 2),
            "gross_tonnes": round(gross_tonnes, 2),
            "ghg_tonnes_co2e": round(line_b["ghg"] / 1000.0, 2),
            "cropland_ha": round(line_b["cropland"] / 10000.0, 2),
            "market_cost_usd": round(mkt_usd, 2),
            "env_shadow_usd": round(env_usd, 2),
            "living_wage_gap_usd": round(soc_usd, 2),
            "net_true_cost_usd": round(true_usd, 2),
        })

    total_true_usd = max(total_mkt_usd * 0.25, total_mkt_usd + total_env_usd + total_hlth_usd + total_soc_usd)
    ghg_intensity_kg_per_kg = boundary_totals["ghg"] / max(1e-6, total_tonnes * 1000.0)
    ext_ratio = total_true_usd / max(1.0, total_mkt_usd)

    # Composite Scope-3 sustainability grade (A..F) based on GHG intensity & externality ratio
    score = max(0.0, min(100.0, 100.0 - ghg_intensity_kg_per_kg * 5.2 - max(0.0, ext_ratio - 1.0) * 14.0))
    grade = "A" if score >= 82 else ("B" if score >= 68 else ("C" if score >= 52 else ("D" if score >= 36 else "F")))

    return {
        "certificate_grade": grade,
        "sustainability_score": round(score, 1),
        "total_gross_tonnes": round(total_tonnes, 2),
        "total_ghg_tonnes_co2e": round(boundary_totals["ghg"] / 1000.0, 2),
        "total_cropland_ha": round(boundary_totals["cropland"] / 10000.0, 2),
        "total_blue_water_m3": round(boundary_totals["blueWater"], 1),
        "total_np_runoff_kg": round(boundary_totals["npRunoff"], 1),
        "total_market_cost_usd": round(total_mkt_usd, 2),
        "total_env_shadow_usd": round(total_env_usd, 2),
        "total_health_daly_usd": round(total_hlth_usd, 2),
        "total_living_wage_gap_usd": round(total_soc_usd, 2),
        "total_true_cost_usd": round(total_true_usd, 2),
        "externality_multiplier": round(ext_ratio, 2),
        "line_items": line_details,
    }
