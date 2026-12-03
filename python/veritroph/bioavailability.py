"""
VERITROPH 3.0 — Bioavailable Nutrient-Loss Footprint (B-NLF)
Models WHO/FAO heme vs. non-heme iron absorption (modulated by phytate:Fe inhibition
and fruit/vegetable ascorbic-acid enhancement) and Miller-Hambidge saturation fractional
zinc absorption across 243 territories, quantifying the Hidden Bioavailability Gap.
"""

from __future__ import annotations

from typing import Dict, List

import numpy as np
import pandas as pd

from .constants import (
    COMMODITIES,
    DATA_BANK_DIR,
    EDIBLE_FRACTION,
    NUTRIENTS,
    NUTRIENTS_PER_TONNE,
    NUTRIENT_RDA,
    OUTPUT_TABLES_DIR,
)
from .etl import write_parquet_with_meta

# Phytate content (mg per kg edible) across commodity archetypes
PHYTATE_MG_PER_KG = {
    "cereals": 3200.0,
    "legumes": 6400.0,
    "greens": 180.0,
    "fruits": 90.0,
    "roots": 750.0,
    "dairy": 0.0,
    "poultry_fish": 0.0,
    "beef": 0.0,
}

# Ascorbic acid (mg per kg edible) enhancing non-heme iron absorption
VITC_MG_PER_KG = {
    "cereals": 0.0,
    "legumes": 25.0,
    "greens": 340.0,
    "fruits": 420.0,
    "roots": 160.0,
    "dairy": 10.0,
    "poultry_fish": 5.0,
    "beef": 0.0,
}

# Bioavailability baseline factors for non-mineral nutrients
BASE_BIOAVAIL = {
    "calories": 0.95,
    "protein": 0.88,
    "vitA": 0.65,
    "folate": 0.72,
}


def compute_bioavailable_nlf(df24: pd.DataFrame, macro24: pd.DataFrame, cs_df: pd.DataFrame) -> Dict[str, object]:
    """Compute raw NLF vs. Bioavailable NLF (B-NLF) across all 243 territories."""
    merged = df24.merge(
        macro24[["iso3"] + [f"cons_{c}" for c in COMMODITIES] + [f"def_w_{n}" for n in NUTRIENTS]],
        on="iso3",
        how="left",
    )

    # Aggregate 2024 waste kg/cap by country x commodity
    waste_piv = cs_df.pivot_table(index="iso3", columns="commodity", values="waste_kg_pc", aggfunc="sum").loc[merged["iso3"]]
    waste_mat = waste_piv[COMMODITIES].to_numpy(dtype=np.float64)
    cons_mat = merged[[f"cons_{c}" for c in COMMODITIES]].to_numpy(dtype=np.float64)

    edible_vec = np.array([EDIBLE_FRACTION[c] for c in COMMODITIES], dtype=np.float64)
    phytate_vec = np.array([PHYTATE_MG_PER_KG[c] for c in COMMODITIES], dtype=np.float64)
    vitc_vec = np.array([VITC_MG_PER_KG[c] for c in COMMODITIES], dtype=np.float64)

    # Dietary phytate & vitamin C intake per day (edible consumption)
    daily_cons_edible = (cons_mat * edible_vec[None, :]) / 365.0
    phytate_mg_day = daily_cons_edible @ phytate_vec
    vitc_mg_day = daily_cons_edible @ vitc_vec
    phytate_mmol_day = phytate_mg_day / 660.04  # molar mass of phytic acid

    # Animal heme share of iron & zinc
    fe_per_kg = np.array([EDIBLE_FRACTION[c] * NUTRIENTS_PER_TONNE[c]["iron"] / 1000.0 for c in COMMODITIES])  # mg Fe / kg
    zn_per_kg = np.array([EDIBLE_FRACTION[c] * NUTRIENTS_PER_TONNE[c]["zinc"] / 1000.0 for c in COMMODITIES])  # mg Zn / kg

    animal_mask = np.array([0, 0, 0, 0, 0, 1, 1, 1], dtype=np.float64)
    fe_tot_day = (cons_mat @ fe_per_kg) / 365.0
    fe_heme_share = np.clip(((cons_mat * animal_mask[None, :]) @ fe_per_kg) / 365.0 / np.maximum(1e-6, fe_tot_day), 0.0, 0.75)

    # WHO/FAO iron absorption:
    # Heme Fe ~25% absorbed; Non-heme Fe 5-15% modulated negatively by phytate & positively by Vit C
    nonheme_abs = np.clip(
        0.105 * np.exp(-0.32 * np.maximum(0.0, phytate_mmol_day - 0.8)) * (1.0 + 0.35 * np.minimum(1.5, vitc_mg_day / 90.0)),
        0.035, 0.22
    )
    fe_abs_rate = np.clip(0.25 * fe_heme_share + nonheme_abs * (1.0 - fe_heme_share), 0.04, 0.24)
    # Relative bioavailability vs. WHO reference diet (~15% Fe absorption)
    fe_rel_bio = np.clip(fe_abs_rate / 0.15, 0.30, 1.40)

    # Miller et al. (2007) saturation model proxy for fractional zinc absorption (FZA)
    zn_tot_day = (cons_mat @ zn_per_kg) / 365.0
    zn_mmol_day = zn_tot_day / 65.38
    fza = np.clip(0.38 / (1.0 + 0.42 * phytate_mmol_day + 0.55 * zn_mmol_day), 0.10, 0.48)
    # Relative zinc bioavailability vs. reference ~0.30 FZA
    zn_rel_bio = np.clip(fza / 0.30, 0.35, 1.35)

    # Compute raw NLF and Bioavailable NLF (B-NLF) across all 6 nutrients
    def_w = merged[[f"def_w_{n}" for n in NUTRIENTS]].to_numpy(dtype=np.float64)
    def_w /= def_w.sum(axis=1, keepdims=True)

    raw_days = np.zeros((len(merged), len(NUTRIENTS)), dtype=np.float64)
    bio_days = np.zeros((len(merged), len(NUTRIENTS)), dtype=np.float64)
    for ni, nname in enumerate(NUTRIENTS):
        n_per_kg = np.array([EDIBLE_FRACTION[c] * NUTRIENTS_PER_TONNE[c][nname] / (NUTRIENT_RDA[nname] * 1000.0) for c in COMMODITIES])
        raw_d = waste_mat @ n_per_kg
        raw_days[:, ni] = raw_d
        if nname == "iron":
            bio_days[:, ni] = raw_d * fe_rel_bio
        elif nname == "zinc":
            bio_days[:, ni] = raw_d * zn_rel_bio
        else:
            bio_days[:, ni] = raw_d * BASE_BIOAVAIL[nname]

    raw_nlf = np.sum(raw_days * def_w, axis=1)
    bio_nlf = np.sum(bio_days * def_w, axis=1)
    bio_gap_pct = 100.0 * (raw_nlf - bio_nlf) / np.maximum(1e-6, raw_nlf)

    out_df = pd.DataFrame({
        "iso3": merged["iso3"],
        "name": merged["name"],
        "macro_region": merged["macro_region"],
        "income_group": merged["income_group"],
        "pop_millions": merged["pop_millions"],
        "phytate_mg_day": np.round(phytate_mg_day, 1),
        "vitc_mg_day": np.round(vitc_mg_day, 1),
        "iron_abs_pct": np.round(fe_abs_rate * 100.0, 2),
        "zinc_fza_pct": np.round(fza * 100.0, 2),
        "raw_nlf_days_pc": np.round(raw_nlf, 2),
        "bioavailable_nlf_days_pc": np.round(bio_nlf, 2),
        "bioavailability_loss_gap_pct": np.round(bio_gap_pct, 2),
        "bio_iron_days_lost": np.round(bio_days[:, 2], 2),
        "bio_zinc_days_lost": np.round(bio_days[:, 3], 2),
    })

    write_parquet_with_meta(out_df, DATA_BANK_DIR / "veritroph_bioavailable_nlf.parquet", "bioavailable_nlf_2024", {"model": "WHO_Miller_Phytate"})

    gap_rows = []
    for mr, sub in out_df.groupby("macro_region"):
        w = sub["pop_millions"].to_numpy()
        gap_rows.append({
            "macro_region": mr,
            "phytate_mg_day_pw": round(float(np.average(sub["phytate_mg_day"], weights=w)), 1),
            "iron_abs_pct_pw": round(float(np.average(sub["iron_abs_pct"], weights=w)), 2),
            "zinc_fza_pct_pw": round(float(np.average(sub["zinc_fza_pct"], weights=w)), 2),
            "raw_nlf_pw": round(float(np.average(sub["raw_nlf_days_pc"], weights=w)), 1),
            "bio_nlf_pw": round(float(np.average(sub["bioavailable_nlf_days_pc"], weights=w)), 1),
            "bio_gap_pct_pw": round(float(np.average(sub["bioavailability_loss_gap_pct"], weights=w)), 1),
        })
    gap_df = pd.DataFrame(gap_rows)
    gap_df.to_csv(OUTPUT_TABLES_DIR / "bioavailability_gap_summary.csv", index=False)
    return {"macro_summary": gap_rows, "global_bio_nlf_pw": round(float(np.average(out_df["bioavailable_nlf_days_pc"], weights=out_df["pop_millions"])), 2)}
