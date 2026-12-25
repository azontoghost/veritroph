"""
Generate the VERITROPH 3.0 Diamond Open-Access JOSS Software Submission Files:
  1) manuscript/joss/paper.md & manuscript/joss/paper.bib (formal JOSS submission)
  2) manuscript/veritroph_joss_software.md (root manuscript copy)
Note: Standalone Scientific Data manuscript is retired and consolidated into the
comprehensive Nature Food Supplementary Information PDF (veritroph_nature_food_SI.pdf).
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from .constants import DATA_BANK_DIR, OUTPUT_PARITY_DIR, OUTPUT_TABLES_DIR, ROOT_DIR

JOSS_FRONTMATTER = """---
title: 'VERITROPH 3.0: An Open Polyglot Python, R, and Stata Toolkit for Safe, Just, and True-Cost Food Systems Modeling'
tags:
  - Python
  - R
  - Stata
  - food security
  - planetary boundaries
  - physical MRIO
  - true cost accounting
authors:
  - name: Samuel Asumadu Sarkodie
    orcid: 0000-0001-5035-5983
    corresponding: true
    email: asumadusarkodiesamuel@yahoo.com
    affiliation: 1
affiliations:
  - name: El99Link Research and Technologies LTD, Kumasi, Ghana
    index: 1
date: 02 December 2026
bibliography: paper.bib
---

"""

JOSS_BODY_TEMPLATE = """# Summary

**VERITROPH 3.0** (*Veritas* [True Cost] + *Trophē* [Nourishment]) is an open-source, cross-language computational software suite linking **Python**, **R**, **Stata 17**, and an interactive **React/TypeScript** web observatory via ZSTD-compressed Apache Parquet tables. It provides researchers, development economists, and policy analysts with an end-to-end, reproducible workflow to compute unified five-stage food loss and waste (FLW) attrition, explicit 96×96 bilateral physical Multi-Regional Input–Output (MRIO) footprints across all nine EAT–Lancet 2.0 planetary boundaries [@eatlancet2025], phytate-adjusted Bioavailable Nutrient-Loss Footprints (B-NLF), Quadratic Almost Ideal Demand System (QUAIDS) fiscal counterfactuals [@banks1997], True Cost Accounting (TCA) shadow prices [@fao2023], and the non-compensatory Safe and Just Food Sustainability Index (SJ-FSI) across **243 territories** and **@@ADM_N@@ Admin-1 subnational regions** across 12 flagship economies.

# Statement of Need

Food-system software tools remain siloed by discipline: physical MRIO footprints live in Python scripts [@willett2019; @poore2018], hierarchical Bayesian uncertainty models live in R [@fao2019; @unep2024], and causal subsidy evaluations live in Stata `.do` files [@springmann2021]. VERITROPH 3.0 bridges all three ecosystems with **verified cross-language numerical parity** (`< 1e-6` agreement between R and Stata native implementations) and zero-friction interfaces:

- **Python (`veritroph`):** Automated World Bank WDI and FAOSTAT bulk/API ETL, 96×96 MRIO Leontief solver & Structural Path Analysis, 200-draw posterior propagation, QUAIDS fiscal simulator, B-NLF bioavailability engine, FLW literature unit standardizer, Scope-3 procurement manifest auditor, global parameter/aggregator robustness suite, and 300-DPI Equal Earth (`EPSG:8857`) publication figure generator.
- **R (`veritrophR` + MCMC pipeline):** Four-chain Metropolis-within-Gibbs hierarchical logit-normal FLW imputation (`max Rhat = @@MAX_RHAT@@`), Katz–Bonacich trade-network vulnerability scoring, and CRAN-style functions `compute_sjfsi()`, `compute_lognormal_affordability()`, and `summarize_bayesian_flw()`.
- **Stata 17 (`stata/pkg/`):** Installable package providing `sjfsi_databank` (Parquet/DTA/CSV loader with automated variable labeling) and `sjfsi_calc` (native 9-boundary SJ-FSI calculator) alongside TWFE, heterogeneity, ARDL-ECM, placebo DiD, and leave-one-region-out scripts.

# Automated Verification & Reproducibility

Running `pytest -v` executes full schema checksum checks across all 13 ZSTD Parquet tables, Hawkins–Simon stability assertions (`spectral radius = @@MRIO_RHO@@`), QUAIDS Slutsky symmetry & homogeneity checks, R MCMC convergence gates, Python–R–Stata parity tests (`max |Delta Q_R| = @@R_DIFF_Q@@`, `max |Delta Q_Stata| = @@ST_DIFF_Q@@`), and out-of-sample 2017–2024 historical inflation shock replay (`OOS R^2 = @@SR_R2@@`, directional spike hit rate `@@SR_HIT@@%`).

# Acknowledgements

This software was developed independently with live empirical inputs from the World Bank World Development Indicators and Natural Earth public-domain vector geometry archives.
"""

JOSS_BIB = r"""@article{rockstrom2023,
  title   = {Safe and just Earth system boundaries},
  author  = {Rockstr{\"o}m, Johan and Gupta, Joyeeta and Qin, Dahe and others},
  journal = {Nature},
  volume  = {619},
  pages   = {102--111},
  year    = {2023},
  doi     = {10.1038/s41586-023-06083-8}
}

@article{eatlancet2025,
  title   = {The EAT--Lancet Commission on healthy, sustainable and just food systems},
  author  = {Rockstr{\"o}m, Johan and Willett, Walter and others},
  journal = {The Lancet},
  year    = {2025}
}

@article{willett2019,
  title   = {Food in the Anthropocene: the EAT--Lancet Commission on healthy diets from sustainable food systems},
  author  = {Willett, Walter and Rockstr{\"o}m, Johan and Loken, Brent and others},
  journal = {The Lancet},
  volume  = {393},
  pages   = {447--492},
  year    = {2019},
  doi     = {10.1016/S0140-6736(18)31788-4}
}

@article{poore2018,
  title   = {Reducing food's environmental impacts through producers and consumers},
  author  = {Poore, Joseph and Nemecek, Thomas},
  journal = {Science},
  volume  = {360},
  number  = {6392},
  pages   = {987--992},
  year    = {2018},
  doi     = {10.1126/science.aaq0216}
}

@article{banks1997,
  title   = {Quadratic Engel curves and consumer demand},
  author  = {Banks, James and Blundell, Richard and Lewbel, Arthur},
  journal = {Review of Economics and Statistics},
  volume  = {79},
  number  = {4},
  pages   = {527--539},
  year    = {1997}
}

@book{fao2019,
  title     = {The State of Food and Agriculture 2019: Moving Forward on Food Loss and Waste Reduction},
  author    = {{FAO}},
  publisher = {Food and Agriculture Organization of the United Nations},
  year      = {2019}
}

@book{fao2023,
  title     = {The State of Food and Agriculture 2023: Revealing the True Cost of Food to Transform Agrifood Systems},
  author    = {{FAO}},
  publisher = {Food and Agriculture Organization of the United Nations},
  year      = {2023}
}

@book{unep2024,
  title     = {Food Waste Index Report 2024: Think Eat Save},
  author    = {{UNEP}},
  publisher = {United Nations Environment Programme},
  year      = {2024}
}

@article{springmann2021,
  title   = {Options for reforming agricultural subsidies from health, climate, and economic perspectives},
  author  = {Springmann, Marco and Freund, Florian},
  journal = {Nature Communications},
  volume  = {13},
  pages   = {82},
  year    = {2022}
}

@article{hirvonen2020,
  title   = {Affordability of the EAT--Lancet reference diet: a global analysis},
  author  = {Hirvonen, Kalle and Bai, Yan and Headey, Derek and Masters, William A.},
  journal = {The Lancet Global Health},
  volume  = {8},
  number  = {1},
  pages   = {e59--e66},
  year    = {2020}
}
"""


def build_companions() -> list[str]:
    manifest = json.loads((DATA_BANK_DIR / "veritroph_databank_manifest.json").read_text(encoding="utf-8"))
    bay = pd.read_csv(OUTPUT_TABLES_DIR / "r_bayesian_diagnostics.csv")
    snap3 = json.loads((DATA_BANK_DIR / "frontier_3_snapshot.json").read_text(encoding="utf-8"))
    r_par = json.loads((OUTPUT_PARITY_DIR / "r_parity_check.json").read_text(encoding="utf-8"))
    st_par = pd.read_csv(OUTPUT_PARITY_DIR / "stata_parity_check.csv").iloc[0]

    reps = {
        "@@MAX_RHAT@@": f"{float(bay['rhat'].max()):.4f}",
        "@@MRIO_RHO@@": f"{float(manifest['mrio_spectral_radius']):.4f}",
        "@@R_DIFF_Q@@": f"{float(r_par['max_abs_diff_quality_pillar']):.2e}",
        "@@ST_DIFF_Q@@": f"{float(st_par['max_diff_q_pillar']):.2e}",
        "@@SR_R2@@": f"{float(snap3['shockReplay']['r2_oos']):.3f}",
        "@@SR_HIT@@": f"{float(snap3['shockReplay']['spike_hit_rate_pct']):.1f}",
        "@@ADM_N@@": str(int(snap3["admin1"]["admin1_count"])),
    }

    joss_body = JOSS_BODY_TEMPLATE
    for k, v in reps.items():
        joss_body = joss_body.replace(k, v)
    assert "@@" not in joss_body

    joss_dir = ROOT_DIR / "manuscript" / "joss"
    joss_dir.mkdir(parents=True, exist_ok=True)
    p_paper = joss_dir / "paper.md"
    p_bib = joss_dir / "paper.bib"
    p_root_md = ROOT_DIR / "manuscript" / "veritroph_joss_software.md"

    p_paper.write_text(JOSS_FRONTMATTER + joss_body, encoding="utf-8")
    p_bib.write_text(JOSS_BIB, encoding="utf-8")
    p_root_md.write_text(joss_body, encoding="utf-8")
    return [str(p_paper), str(p_bib), str(p_root_md)]


if __name__ == "__main__":
    print(json.dumps(build_companions(), indent=2))
