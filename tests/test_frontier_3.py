"""VERITROPH 3.0 verification suite: QUAIDS, Bioavailability, Admin-1, Shock Replay, Scope-3 & Open Science."""

from __future__ import annotations

import json
import subprocess

import pandas as pd

from veritroph.constants import DATA_BANK_DIR, OUTPUT_TABLES_DIR, ROOT_DIR
from veritroph.flw_harvester import standardize_flw_observation
from veritroph.quaids import verify_quaids_axioms
from veritroph.scope3_audit import evaluate_scope3_manifest


def test_quaids_axioms_and_pareto_recycling() -> None:
    ax = verify_quaids_axioms()
    assert ax["symmetry_max_err"] < 1e-12
    assert ax["homogeneity_max_err"] < 1e-12

    q_sum = pd.read_csv(OUTPUT_TABLES_DIR / "quaids_elasticity_welfare.csv")
    glob = q_sum[q_sum["income_group"] == "Global"].set_index("regime")
    # Uncompensated tax hurts affordability; Pareto recycling improves BOTH affordability and SJ-FSI
    assert float(glob.loc["Uncompensated_BeefTax_35pct", "delta_affordability_pw"]) < 0.0
    assert float(glob.loc["Pareto_SafeJust_Recycle", "delta_affordability_pw"]) > 0.05
    assert float(glob.loc["Pareto_SafeJust_Recycle", "delta_sjfsi_pw"]) > float(glob.loc["Uncompensated_BeefTax_35pct", "delta_sjfsi_pw"])


def test_bioavailable_nlf_bounds() -> None:
    bnlf = pd.read_parquet(DATA_BANK_DIR / "veritroph_bioavailable_nlf.parquet")
    assert len(bnlf) == 243
    assert (bnlf["bioavailable_nlf_days_pc"] <= bnlf["raw_nlf_days_pc"] + 1e-6).all()
    assert (bnlf["iron_abs_pct"] >= 3.5).all() and (bnlf["iron_abs_pct"] <= 25.0).all()


def test_admin1_and_historical_shock_replay() -> None:
    adm = pd.read_parquet(DATA_BANK_DIR / "veritroph_admin1_subnational.parquet")
    assert len(adm) == 96
    assert adm["iso3"].nunique() == 12
    # Positive within-country SJ-FSI spread across every flagship nation
    spreads = adm.groupby("iso3")["sjfsi"].agg(lambda s: s.max() - s.min())
    assert (spreads > 0.01).all()

    snap3 = json.loads((DATA_BANK_DIR / "frontier_3_snapshot.json").read_text(encoding="utf-8"))
    assert snap3["shockReplay"]["r2_oos"] > 0.20
    assert snap3["shockReplay"]["spike_hit_rate_pct"] > 60.0


def test_flw_harvester_and_scope3_monotonicity() -> None:
    w1 = standardize_flw_observation("greens", 16.4, "dry_matter_pct")
    w2 = standardize_flw_observation("cereals", 10.0, "wet_weight_pct")
    w3 = standardize_flw_observation("fruits", 10.0, "retail_shrink_pct")
    assert 0.05 < w1 < 0.25
    assert w2 == 0.10
    assert w3 == 0.088

    low_beef = evaluate_scope3_manifest([{"origin_hub": "USA", "commodity": "legumes", "tonnes": 500.0}])
    high_beef = evaluate_scope3_manifest([{"origin_hub": "BRA", "commodity": "beef", "tonnes": 500.0}])
    assert low_beef["sustainability_score"] > high_beef["sustainability_score"]
    assert low_beef["certificate_grade"] in ("A", "B")
    assert high_beef["certificate_grade"] in ("D", "F")


def test_open_science_metadata_r_pkg_and_companion_papers() -> None:
    zen = json.loads((ROOT_DIR / ".zenodo.json").read_text(encoding="utf-8"))
    assert "VERITROPH" in zen["title"]
    assert zen["creators"][0]["orcid"] == "0000-0001-5035-5983"

    cff = (ROOT_DIR / "CITATION.cff").read_text(encoding="utf-8")
    assert "0000-0001-5035-5983" in cff

    assert (ROOT_DIR / "r_pkg" / "veritrophR" / "DESCRIPTION").exists()
    assert (ROOT_DIR / "manuscript" / "veritroph_nature_food.pdf").stat().st_size > 500_000
    assert (ROOT_DIR / "manuscript" / "veritroph_nature_food_SI.pdf").stat().st_size > 200_000
    assert (ROOT_DIR / "figures" / "figS1_robustness_sensitivity.png").stat().st_size > 100_000
    assert (ROOT_DIR / "manuscript" / "joss" / "paper.md").stat().st_size > 1_000
    assert (ROOT_DIR / "manuscript" / "joss" / "paper.bib").stat().st_size > 500
    assert (ROOT_DIR / "submission" / "nature_food_cover_letter.md").exists()
    assert (ROOT_DIR / "submission" / "nature_portfolio_reporting_summary.md").exists()
    assert not (ROOT_DIR / "manuscript" / "veritroph_scientific_data.tex").exists()

    param_df = pd.read_csv(OUTPUT_TABLES_DIR / "robustness_param_sweep.csv")
    agg_df = pd.read_csv(OUTPUT_TABLES_DIR / "robustness_aggregators.csv")
    lomo_df = pd.read_csv(OUTPUT_TABLES_DIR / "robustness_lomo.csv")
    stata_rob = pd.read_csv(OUTPUT_TABLES_DIR / "stata_robustness.csv")
    assert len(param_df) == 15 and (param_df["corridor_territories"] == 0).all()
    assert len(agg_df) == 5 and (agg_df["corridor_n"] == 0).all()
    assert len(lomo_df) == 8 and (lomo_df["corridor_territories"] == 0).all()
    assert len(stata_rob) == 10

    res = subprocess.run(["python", str(ROOT_DIR / "scripts" / "verify_code_only_repo.py")], capture_output=True, text=True)
    assert res.returncode == 0


def test_veritroph_branding_clean() -> None:
    import re

    legacy_pat = re.compile("terra" + "balance", re.IGNORECASE)
    skip_dirs = {"node_modules", "dist", ".git", "__pycache__", ".pytest_cache"}
    text_exts = {
        ".py", ".tex", ".md", ".ts", ".tsx", ".html", ".json", ".cff",
        ".ado", ".sthlp", ".pkg", ".toc", ".do", ".R", ".yml", ".yaml",
        ".bib", ".toml", ".gitignore", ".txt", ".sh", ".ps1",
    }
    for p in ROOT_DIR.rglob("*"):
        if any(part in skip_dirs for part in p.parts):
            continue
        assert not legacy_pat.search(p.name), f"Found legacy name in path: {p}"
        if not p.is_file():
            continue
        if p.suffix not in text_exts and p.name not in {"stata.toc", ".gitignore", "Makefile", "Dockerfile", "DESCRIPTION", "NAMESPACE"}:
            continue
        txt = p.read_text(encoding="utf-8", errors="replace")
        assert not legacy_pat.search(txt), f"Found legacy name in file: {p}"
