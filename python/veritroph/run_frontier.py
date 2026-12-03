"""
VERITROPH 3.0 — Unified Frontier Runner
Executes:
  1) Endogenous QUAIDS Fiscal-Substitution Analysis
  2) Bioavailable Nutrient-Loss Footprint (B-NLF)
  3) Admin-1 Subnational Downscaling (64 regions) & Historical Shock Replay (2016-2024)
  4) Standardized FLW Literature Harvest & Sample Scope-3 Audit Certificate
Updates veritroph_databank_manifest.json and exports frontier_3_snapshot.json.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Dict

import pandas as pd
import pyarrow.parquet as pq

from .bioavailability import compute_bioavailable_nlf
from .constants import DATA_BANK_DIR
from .flw_harvester import run_literature_harvest_sample
from .quaids import run_quaids_analysis
from .scope3_audit import evaluate_scope3_manifest
from .subnational_nowcast import run_admin1_downscaling, run_historical_shock_replay


def run_all_frontier_modules() -> Dict[str, object]:
    df24 = pd.read_parquet(DATA_BANK_DIR / "veritroph_regional_2024.parquet")
    panel_df = pd.read_parquet(DATA_BANK_DIR / "veritroph_regional_panel.parquet")
    macro_df = pd.read_parquet(DATA_BANK_DIR / "raw_macro_panel.parquet")
    macro24 = macro_df[macro_df["year"] == 2024].copy()
    cs_df = pd.read_parquet(DATA_BANK_DIR / "veritroph_commodity_stage.parquet")

    quaids_res = run_quaids_analysis(df24, macro24)
    bnlf_res = compute_bioavailable_nlf(df24, macro24, cs_df)
    adm_res = run_admin1_downscaling(df24)
    replay_res = run_historical_shock_replay(panel_df, macro_df)
    harvest_res = run_literature_harvest_sample()
    scope3_sample = evaluate_scope3_manifest([
        {"origin_hub": "BRA", "commodity": "beef", "tonnes": 35.0, "loss_rate_pct": 14.0},
        {"origin_hub": "USA", "commodity": "cereals", "tonnes": 650.0, "loss_rate_pct": 12.0},
        {"origin_hub": "SSA_HUB", "commodity": "legumes", "tonnes": 420.0, "loss_rate_pct": 18.0},
        {"origin_hub": "EU27", "commodity": "greens", "tonnes": 380.0, "loss_rate_pct": 16.0},
    ])

    snapshot = {
        "schemaVersion": "3.0.0",
        "generatedUtc": datetime.now(timezone.utc).isoformat(),
        "quaids": quaids_res,
        "bioavailableNlf": bnlf_res,
        "admin1": adm_res,
        "shockReplay": replay_res,
        "literatureHarvest": harvest_res,
        "sampleScope3Audit": scope3_sample,
    }
    (DATA_BANK_DIR / "frontier_3_snapshot.json").write_text(json.dumps(snapshot, indent=2), encoding="utf-8")

    # Update manifest checksums to include the 4 new Parquet tables (total 13)
    manifest_path = DATA_BANK_DIR / "veritroph_databank_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for fname in [
        "veritroph_quaids_welfare.parquet",
        "veritroph_bioavailable_nlf.parquet",
        "veritroph_admin1_subnational.parquet",
        "veritroph_shock_replay.parquet",
    ]:
        p = DATA_BANK_DIR / fname
        if p.exists():
            manifest["parquet_artifacts"][fname] = {
                "sha256": hashlib.sha256(p.read_bytes()).hexdigest(),
                "bytes": p.stat().st_size,
                "rows": pq.read_metadata(p).num_rows,
            }
    manifest["version"] = "3.0.0"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return snapshot


if __name__ == "__main__":
    out = run_all_frontier_modules()
    print(json.dumps({
        "quaids_global": out["quaids"]["global_summary"],
        "global_bio_nlf_pw": out["bioavailableNlf"]["global_bio_nlf_pw"],
        "admin1_count": out["admin1"]["admin1_count"],
        "shock_replay_r2": out["shockReplay"]["r2_oos"],
        "shock_replay_hit_pct": out["shockReplay"]["spike_hit_rate_pct"],
        "sample_scope3_grade": out["sampleScope3Audit"]["certificate_grade"],
    }, indent=2))
