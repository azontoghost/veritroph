# VERITROPH 3.0

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24878186.svg)](https://doi.org/10.5281/zenodo.24878186)

**Unified Farm-to-Fork Physical MRIO, Nine-Boundary Safe & Just Food Sustainability Index (SJ-FSI), QUAIDS Demand Substitution, Bioavailable Nutrient-Loss Footprints, and True Cost Accounting Platform**

- **Author:** Samuel Asumadu Sarkodie (Corresponding Author)
- **Affiliation:** El99Link Research and Technologies LTD, Kumasi, Ghana
- **Email:** asumadusarkodiesamuel@yahoo.com
- **ORCID:** https://orcid.org/0000-0001-5035-5983

---

## Architecture & Modules

**VERITROPH 3.0** (*Veritas* [True Cost] + *Trophē* [Nourishment]) connects **Python**, **R 4.5.2 (`veritrophR`)**, **Stata 17 (`sjfsi_databank`, `sjfsi_calc`)**, and an interactive **React/TypeScript Observatory** via ZSTD-compressed Apache Parquet files across **243 inhabited ISO 3166-1 territories (2015–2024)** and **96 Admin-1 subnational regions across 12 flagship economies**:

1. **Empirical Ingestion (`python/veritroph/etl.py`):** Pulls live World Bank WDI indicators, FAOSTAT Food Balance Sheet REST/bulk-ZIP series, and Natural Earth 110m vector boundaries alongside curated FAO/UNEP FLW anchors into versioned Parquet tables.
2. **Bayesian FLW Harmonizer & Trade Network (`r/`):** Runs a 4-chain hierarchical logit-normal MCMC model (`max Rhat < 1.05`) emitting 200 posterior draws (`9,720 x 200`) plus Katz–Bonacich bilateral import-shock propagation.
3. **96x96 Bilateral MRIO & 9-Boundary SJ-FSI (`python/veritroph/mrio.py`, `model.py`):** Evaluates all 9 EAT-Lancet 2.0 boundaries, Structural Path Analysis (SPA) leakage flows, and propagates all 200 MCMC draws into country score & rank credible intervals.
4. **VERITROPH 3.0 Frontier & Robustness Modules (`quaids.py`, `bioavailability.py`, `subnational_nowcast.py`, `flw_harvester.py`, `scope3_audit.py`, `robustness.py`):**
   - **QUAIDS Fiscal-Substitution Engine:** Slutsky-symmetric 8-commodity demand system evaluating uncompensated ruminant taxes vs. revenue-recycled legume/voucher packages.
   - **Bioavailable NLF (B-NLF):** WHO/FAO heme/non-heme iron and Miller–Hambidge phytate-zinc absorption adjustment.
   - **Admin-1 Subnational Downscaling & OOS Shock Replay:** 96 subnational regions across 12 flagship countries + 2017–2024 out-of-sample inflation replay validation.
   - **Scope-3 Procurement Auditor & Global Robustness Suite:** Graded (`A`–`F`) supply-chain audit API (`POST /api/audit/scope3`) alongside 15 parameter perturbations, 5 aggregator checks, and 8-region Stata LOMO jackknives.
5. **Interactive Web Observatory (`src/`, `server.ts`):** Features the **VERITROPH Lab** (`FrontierLabView`) with a 100% zero-sum agricultural subsidy allocator, one-click 1200×675 PNG Country Report Card exporter, live Scope-3 auditor, and polyglot code snippets.
6. **Manuscripts & Supplementary Codebook (`manuscript/`):** Flagship *Nature Food* article (`veritroph_nature_food.pdf`), consolidated *Nature Food* Supplementary Information & 13-Table Data Codebook (`veritroph_nature_food_SI.pdf`), and diamond-open-access JOSS software paper (`manuscript/joss/paper.md`).

## Quick Start

```bash
# Run full automated pipeline + tests + web build:
make all

# Or execute the verification test suite:
pytest -v tests/

# Launch interactive observatory:
npm run dev
```

## Citation

If you use the VERITROPH 3.0 codebase, R package (`veritrophR`), Stata toolkit (`sjfsi_databank`, `sjfsi_calc`), or Web Observatory, please cite the Zenodo archive:

> Sarkodie, S. A. (2026). *VERITROPH 3.0: Unified Farm-to-Fork Physical MRIO, Nine-Boundary Safe & Just Food Sustainability Index, QUAIDS Demand Substitution, and True Cost Accounting Platform* (Version 3.0.1) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.24878186

*(To cite all versions generally, use the Zenodo concept DOI [10.5281/zenodo.24878185](https://doi.org/10.5281/zenodo.24878185).)*

```bibtex
@software{sarkodie_veritroph_2026,
  author       = {Sarkodie, Samuel Asumadu},
  title        = {{VERITROPH 3.0: Unified Farm-to-Fork Physical MRIO, Nine-Boundary Safe \& Just Food Sustainability Index, QUAIDS Demand Substitution, and True Cost Accounting Platform}},
  month        = dec,
  year         = 2026,
  publisher    = {Zenodo},
  version      = {3.0.1},
  doi          = {10.5281/zenodo.24878186},
  url          = {https://doi.org/10.5281/zenodo.24878186}
}
```
