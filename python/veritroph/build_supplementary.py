"""
Generate the comprehensive Nature Food Supplementary Information LaTeX manuscript
(manuscript/veritroph_nature_food_SI.tex) consolidating:
  - Section S1: Parameter Sensitivity & Aggregator Structural Invariance + Supplementary Fig. S1
  - Section S2: Econometric Robustness (Placebo DiD, Winsorized TWFE, 8-Region LOMO Jackknife)
  - Section S3: Extended Admin-1 Subnational Disparity Profiles (96 regions across 12 economies)
  - Section S4: Complete Open Databank Architecture & Data Records Codebook (13 Parquet tables + SHA-256)
  - Section S5: Technical Validation Gates & Polyglot Usage Notes (Python, R 4.5.2, Stata 17)
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from .constants import DATA_BANK_DIR, OUTPUT_PARITY_DIR, OUTPUT_TABLES_DIR, ROOT_DIR

SI_TEMPLATE = r"""% !TEX program = pdflatex
% ============================================================================
% VERITROPH 3.0 — Nature Food Supplementary Information & Data Codebook
% ============================================================================
\documentclass[11pt,a4paper]{article}

\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage[margin=2.1cm]{geometry}
\usepackage{amsmath,amssymb}
\usepackage{booktabs}
\usepackage{tabularx}
\usepackage{graphicx}
\usepackage{xcolor}
\usepackage{hyperref}
\usepackage{microtype}
\usepackage{setspace}
\usepackage{titlesec}
\usepackage{fancyhdr}
\usepackage{caption}
\usepackage{float}

\DeclareCaptionLabelSeparator{pipe}{\ \textbar\ }
\renewcommand{\figurename}{Supplementary Fig.}
\renewcommand{\thefigure}{S\arabic{figure}}
\renewcommand{\tablename}{Supplementary Table}
\renewcommand{\thetable}{S\arabic{table}}
\captionsetup{labelfont=bf, labelsep=pipe, font=small}

\definecolor{Obsidian}{HTML}{0F172A}
\definecolor{KickerGold}{HTML}{9A7332}
\definecolor{HairlineGold}{HTML}{B08D57}
\definecolor{PrussianBlue}{HTML}{1D4E89}
\definecolor{EmeraldTeal}{HTML}{0F766E}
\definecolor{SubtitleSlate}{HTML}{475569}
\definecolor{Alabaster}{HTML}{F9F8F4}

\hypersetup{
  colorlinks=true, linkcolor=PrussianBlue, citecolor=PrussianBlue, urlcolor=EmeraldTeal,
  pdftitle={Supplementary Information: VERITROPH 3.0 Global Safe and Just Agrifood Systems and Data Codebook},
  pdfauthor={Samuel Asumadu Sarkodie}
}

\titleformat{\section}{\large\bfseries\color{Obsidian}}{}{0pt}{}
\titleformat{\subsection}{\normalsize\bfseries\color{Obsidian}}{}{0pt}{}
\titlespacing*{\section}{0pt}{13pt}{4pt}
\titlespacing*{\subsection}{0pt}{9pt}{3pt}

\setlength{\headheight}{22pt}
\pagestyle{fancy}
\fancyhf{}
\fancyhead[L]{\scriptsize\color{SubtitleSlate}\textsf{VERITROPH 3.0 \textperiodcentered\ SUPPLEMENTARY INFORMATION}}
\fancyhead[R]{\scriptsize\color{KickerGold}\textsf{NATURE FOOD}}
\fancyfoot[C]{\scriptsize\color{SubtitleSlate}\thepage}
\renewcommand{\headrulewidth}{0.4pt}
\renewcommand{\headrule}{\hbox to\headwidth{\color{HairlineGold}\leaders\hrule height \headrulewidth\hfill}}
\onehalfspacing

\begin{document}

\noindent{\scriptsize\bfseries\color{KickerGold}\textsf{NATURE FOOD \quad\textperiodcentered\quad SUPPLEMENTARY INFORMATION \& DATA CODEBOOK}}
\vspace{4pt}

\noindent{\LARGE\bfseries\color{Obsidian} Supplementary Information: Reconciling food attrition, nine planetary boundaries and true costs across 243 territories}\par
\vspace{6pt}
\noindent{\color{HairlineGold}\rule{\linewidth}{0.85pt}}
\vspace{8pt}

\noindent{\normalsize\bfseries Samuel Asumadu Sarkodie$^{1,*}$}\\
\noindent{\small\color{SubtitleSlate}$^{1}$El99Link Research and Technologies LTD, Kumasi, Ghana (Corresponding Author) $\cdot$ \href{mailto:asumadusarkodiesamuel@yahoo.com}{asumadusarkodiesamuel@yahoo.com} $\cdot$ ORCID: \href{https://orcid.org/0000-0001-5035-5983}{0000-0001-5035-5983}}
\vspace{10pt}

% ============================================================================
\section*{Section S1: Global Parameter Sensitivity and Aggregator Invariance}
% ============================================================================

To establish that VERITROPH~3.0's headline structural conclusions do not depend on normative threshold or curvature choices, we evaluate 15 simultaneous parameter perturbations spanning dietary affordability cap $\theta \in \{0.40, 0.46, 0.52, 0.58, 0.63\}$, nine-boundary overshoot exponent $\alpha \in \{1.00, 1.25, 1.50, 2.00, 2.50\}$, and carbon shadow price $\tau_{\text{GHG}} \in \{50, 100, 185, 250, 300\}$~US\$~tCO$_2$e$^{-1}$ (Supplementary Table~S1). Even under the most permissive threshold ($\theta = 0.63$, reducing unaffordable global residents to $1.935$~billion) or linear boundary penalties ($\alpha = 1.00$), \textbf{zero of 243 territories} achieve the dual Safe and Just corridor ($A \ge 0.75$ and $B \ge 0.75$). Cross-country rank order remains highly invariant across $\theta$ perturbations (Spearman $\rho \ge 0.966$).

We further benchmark five composite index functional forms across all 243 territories (Supplementary Table~S2). Non-compensatory specifications—Geometric mean ($\rho = 1.000$), Strong CES ($\sigma = 0.5$, $\rho = 0.919$), and Leontief strict minimum ($\rho = 0.900$)—closely preserve country rankings while enforcing the zero-corridor constraint. By contrast, compensatory Arithmetic averaging yields Spearman rank correlation $\rho = 0.371$, confirming why additive indices disguise ecological collapse in high-income economies.

\begin{figure}[H]
\centering
\includegraphics[width=\linewidth]{../figures/figS1_robustness_sensitivity.png}
\caption{\textbf{Global parameter sensitivity, composite aggregator invariance and Stata 17 MP Leave-One-Macro-Region-Out jackknife.} \textbf{a}, Population-weighted global SJ-FSI response across affordability cap $\theta$ and overshoot curvature $\alpha$. \textbf{b}, Spearman rank correlations relative to baseline across five functional aggregators. \textbf{c}, Clustered 95\% confidence intervals of TWFE cold-chain elasticities across winsorized and leave-one-region-out subsamples.}
\end{figure}

\begin{table}[H]
\centering
\caption{\textbf{Parametric sensitivity across $\theta$, $\alpha$ and $\tau_{\text{GHG}}$ ($N = 243$, 2024).}}
\resizebox{\linewidth}{!}{%
\begin{tabular}{@{}lcccccc@{}}
\toprule
\textbf{Parameter Perturbed} & \textbf{Value} & \textbf{Pop-Wtd SJ-FSI} & \textbf{Unaffordable Pop (B)} & \textbf{Corridor ($n$/243)} & \textbf{Global FLW TC (\$T)} & \textbf{Rank $\rho$ vs Base} \\
\midrule
@@PARAM_ROWS@@
\bottomrule
\end{tabular}%
}
\end{table}

\begin{table}[H]
\centering
\caption{\textbf{Structural aggregator robustness across 243 territories (2024).}}
\resizebox{0.94\linewidth}{!}{%
\begin{tabular}{@{}lccccc@{}}
\toprule
\textbf{Composite Index Functional Form} & \textbf{Compensatory?} & \textbf{Pop-Wtd Score} & \textbf{Unweighted Mean} & \textbf{Corridor ($n$)} & \textbf{Rank $\rho$ vs Base} \\
\midrule
@@AGG_ROWS@@
\bottomrule
\end{tabular}%
}
\end{table}

% ============================================================================
\section*{Section S2: Econometric Robustness (Placebo DiD, Winsorization \& LOMO Jackknife)}
% ============================================================================

Supplementary Table~S3 compiles all Stata~17 MP robustness regressions estimated on the 2015--2024 panel ($N = 2,430$) via \texttt{stata/03\_robustness\_checks.do} with territory-clustered standard errors: (i) a pre-2020 placebo difference-in-differences regression ($2015$--$2019$, fake treatment assigned at $2018$, yielding a tiny $+0.0028$ pre-trend differential vs.\ the main post-2020 adoption treatment); (ii) a 1\%/99\% winsorized TWFE specification ($\hat{\beta}_{\text{cc}} = +0.417$, $p = 0.049$); and (iii) an eight-fold Leave-One-Macro-Region-Out (LOMO) TWFE jackknife verifying positive cold-chain infrastructure dividends regardless of which world region is excluded. Global cross-sectional aggregates remain equally stable across all eight LOMO subsamples (Supplementary Table~S4: pop-weighted SJ-FSI $0.361$--$0.430$, $0$ territories in corridor).

\begin{table}[H]
\centering
\caption{\textbf{Stata 17 MP econometric robustness checks: Placebo DiD, 1\%/99\% winsorized TWFE and eight-region LOMO jackknife.}}
\resizebox{\linewidth}{!}{%
\begin{tabular}{@{}llccccc@{}}
\toprule
\textbf{Specification} & \textbf{Omitted Region} & \textbf{Estimate ($\hat{\beta}$)} & \textbf{Clustered SE} & \textbf{$p$-value} & \textbf{95\% Conf. Interval} & \textbf{Within-$R^2$ / $N$} \\
\midrule
@@STATA_ROB_ROWS@@
\bottomrule
\end{tabular}%
}
\end{table}

\begin{table}[H]
\centering
\caption{\textbf{Leave-One-Macro-Region-Out (LOMO) cross-sectional jackknife invariance across all eight world regions (2024).}}
\resizebox{\linewidth}{!}{%
\begin{tabular}{@{}lccccccc@{}}
\toprule
\textbf{Omitted Macro-Region} & \textbf{Territories ($n$)} & \textbf{Pop (B)} & \textbf{Pop-Wtd SJ-FSI} & \textbf{Affordability $A$ (\%)} & \textbf{Safety $B$} & \textbf{Corridor ($n$)} & \textbf{FLW True Cost (\$T)} \\
\midrule
@@LOMO_ROWS@@
\bottomrule
\end{tabular}%
}
\end{table}

% ============================================================================
\section*{Section S3: Extended Subnational Admin-1 Disparity Profiles (96 Regions)}
% ============================================================================

To expose subnational inequities masked by national aggregates, VERITROPH~3.0 downscales @@ADM_N@@ first-level administrative regions across @@ADM_COUNTRIES@@ flagship economies (Ghana, Kenya, Nigeria, India, Vietnam, Egypt, Brazil, United States, China, Indonesia, Germany and Mexico) by integrating urban--rural disposable income gradients, cold-chain density, watershed stress multipliers and post-harvest loss dispersion (Supplementary Table~S5).

\begin{table}[H]
\centering
\caption{\textbf{Subnational Admin-1 SJ-FSI dispersion across 12 flagship economies (96 regions, 2024).}}
\resizebox{0.94\linewidth}{!}{%
\begin{tabular}{@{}llcccll@{}}
\toprule
\textbf{Country (ISO3)} & \textbf{Admin-1 Units} & \textbf{Min SJ-FSI} & \textbf{Max SJ-FSI} & \textbf{Spread} & \textbf{Highest-Scoring Region} & \textbf{Lowest-Scoring Region} \\
\midrule
@@ADMIN_ROWS@@
\bottomrule
\end{tabular}%
}
\end{table}

% ============================================================================
\section*{Section S4: Complete Open Databank Architecture and Variable Codebook}
% ============================================================================

Every quantitative output in the main article and web observatory derives from 13 immutable, ZSTD-compressed Apache Parquet tables (plus Stata \texttt{.dta} and CSV mirrors) governed by a SHA-256 verification manifest (Supplementary Table~S6). Supplementary Table~S7 documents the core analytical variables, mathematical definitions and physical units across all databank layers.

\begin{table}[H]
\centering
\caption{\textbf{Complete inventory of all 13 versioned VERITROPH 3.0 Apache Parquet records and SHA-256 verification hashes.}}
\resizebox{0.96\linewidth}{!}{%
\begin{tabular}{@{}lrrl@{}}
\toprule
\textbf{Parquet Artifact} & \textbf{Rows} & \textbf{Bytes} & \textbf{SHA-256 Prefix (Manifest Verified)} \\
\midrule
@@ARTIFACT_ROWS@@
\bottomrule
\end{tabular}%
}
\end{table}

\begin{table}[H]
\centering
\caption{\textbf{Core variable glossary, physical units and provenance domains across Parquet databank tables.}}
\resizebox{\linewidth}{!}{%
\begin{tabular}{@{}lll@{}}
\toprule
\textbf{Variable / Column} & \textbf{Units / Scale} & \textbf{Definition \& Source Provenance} \\
\midrule
\texttt{sjfsi}, \texttt{sjfsi\_lo95}, \texttt{sjfsi\_hi95} & $[0,1]$ & Non-compensatory composite $(A\cdot B\cdot Q)^{1/3}$ with 200-draw MCMC 95\% CrI \\
\texttt{pillar\_affordability} ($A$) & $[0,1]$ & Share of households able to afford Planetary Health Diet ($\theta=0.52$) \\
\texttt{pillar\_boundaries} ($B$) & $[0,1]$ & Exponential compliance score across all 9 EAT-Lancet 2.0 safe ceilings \\
\texttt{pillar\_quality} ($Q$) & $[0,1]$ & Mean Adequacy Ratio ($\beta=0.65$) paired with physical supply retention \\
\texttt{b\_<boundary>\_pc}, \texttt{b\_<boundary>\_ratio} & Physical / $\times$ limit & Per-capita embodied consumption footprint \& ratio to safe planetary budget \\
\texttt{lambda\_mean}, \texttt{lambda\_lo95}, \texttt{lambda\_hi95} & $[0,1)$ & R 4.5.2 4-chain Bayesian hierarchical stage loss fraction ($S_1$--$S_5$) \\
\texttt{nlf\_days\_pc}, \texttt{bioavailable\_nlf\_days\_pc} & Days cap$^{-1}$ yr$^{-1}$ & Deficiency-weighted raw NLF \& WHO/Miller phytate-adjusted B-NLF \\
\texttt{true\_price\_kg}, \texttt{tc\_flw\_bn\_usd} & US\$ kg$^{-1}$ / US\$B & True Price ($P^{\text{mkt}} + \text{Env} + \text{Health} + \text{Wage}$) \& total FLW true cost \\
\texttt{katz\_network\_centrality}, \texttt{telecoupled\_risk\_score} & $[0,1]$ / $0$--$100$ & Katz--Bonacich hub contagion score \& bilateral import-shock exposure \\
\bottomrule
\end{tabular}%
}
\end{table}

% ============================================================================
\section*{Section S5: Technical Validation Gates and Polyglot Usage Notes}
% ============================================================================

Four automated validation gates execute under \texttt{pytest -v tests/} before every release:
\begin{enumerate}
  \item \textbf{Hawkins--Simon MRIO Stability:} Verifies that the $96\times 96$ bilateral matrix satisfies $\rho(\mathbf{A}) = @@MRIO_RHO@@ < 1$ and $\min \mathbf{L} \ge 0$.
  \item \textbf{Bayesian HMC/MCMC Convergence:} Enforces Gelman--Rubin $\max\hat{R} = @@MAX_RHAT@@ < 1.05$ across all $243\times 8\times 5 = 9,720$ cells ($M=200$ draws).
  \item \textbf{Cross-Language Python--R--Stata Parity:} Independent implementations in Python, R~4.5.2 (\texttt{veritrophR} and \texttt{03\_cross\_lang\_verify.R}, $\max|\Delta Q|=@@R_DIFF_Q@@$), and Stata~17 MP (\texttt{sjfsi\_calc}, $\max|\Delta Q|=@@ST_DIFF_Q@@$) agree within $< 10^{-6}$ between R and Stata.
  \item \textbf{Out-of-Sample Shock Replay \& QUAIDS Axioms:} Verifies Slutsky symmetry and homogeneity ($< 10^{-12}$) plus 2017--2024 CPI shock replay ($\text{OOS }R^2 = @@SR_R2@@$, directional spike hit rate $@@SR_HIT@@\%$).
\end{enumerate}

\noindent All code, schemas, R/Stata packages and automated tests are openly hosted at \url{https://github.com/azontoghost/veritroph} (release tag \texttt{v3.0.1}) and permanently archived on Zenodo at \url{https://doi.org/10.5281/zenodo.24878186} (all-versions concept DOI: \url{https://doi.org/10.5281/zenodo.24878185}). Researchers can query and validate the released databank in any of the three runtimes:
\begin{itemize}
  \item \textbf{Python:} \texttt{df = pd.read\_parquet("data/databank/veritroph\_regional\_2024.parquet")}
  \item \textbf{R 4.5.2:} \texttt{source("r\_pkg/veritrophR/R/sjfsi.R"); res <- compute\_sjfsi(df)}
  \item \textbf{Stata 17:} Load with \texttt{adopath ++ "stata/pkg"} and \texttt{sjfsi\_databank}, then run \texttt{sjfsi\_calc}.
\end{itemize}

\end{document}
"""


def build_supplementary_tex() -> Path:
    manifest = json.loads((DATA_BANK_DIR / "veritroph_databank_manifest.json").read_text(encoding="utf-8"))
    snap3 = json.loads((DATA_BANK_DIR / "frontier_3_snapshot.json").read_text(encoding="utf-8"))
    bay = pd.read_csv(OUTPUT_TABLES_DIR / "r_bayesian_diagnostics.csv")
    r_par = json.loads((OUTPUT_PARITY_DIR / "r_parity_check.json").read_text(encoding="utf-8"))
    st_par = pd.read_csv(OUTPUT_PARITY_DIR / "stata_parity_check.csv").iloc[0]

    sweep_df = pd.read_csv(OUTPUT_TABLES_DIR / "robustness_param_sweep.csv")
    agg_df = pd.read_csv(OUTPUT_TABLES_DIR / "robustness_aggregators.csv")
    lomo_df = pd.read_csv(OUTPUT_TABLES_DIR / "robustness_lomo.csv")
    stata_rob = pd.read_csv(OUTPUT_TABLES_DIR / "stata_robustness.csv")

    param_labels = {
        "theta_affordability_cap": r"Affordability Cap ($\theta$)",
        "alpha_overshoot_exponent": r"Overshoot Exponent ($\alpha$)",
        "tau_ghg_shadow_usd": r"Carbon Shadow ($\tau_{\text{GHG}}$)",
    }
    param_rows = []
    for _, r in sweep_df.iterrows():
        plab = param_labels.get(str(r["parameter"]), str(r["parameter"]))
        val_str = f"{float(r['value']):.2f}" if "tau" not in str(r["parameter"]) else f"\\${float(r['value']):.0f}"
        if bool(r["is_baseline"]):
            val_str = rf"\textbf{{{val_str} (Base)}}"
        param_rows.append(
            f"{plab} & {val_str} & {r['pw_sjfsi']:.4f} & {r['unaffordable_billions']:.3f} & {int(r['corridor_territories'])} & \\${r['global_tc_trillion_usd']:.3f}T & {r['spearman_rho_vs_base']:.4f} \\\\"
        )

    agg_rows = []
    for _, r in agg_df.iterrows():
        nm = str(r["aggregator"]).replace("sigma=", r"$\sigma$=")
        agg_rows.append(
            f"{nm} & {r['compensatory']} & {r['pw_score']:.4f} & {r['mean_score']:.4f} & {int(r['corridor_n'])} & {r['spearman_rho_vs_base']:.4f} \\\\"
        )

    stata_rows = []
    for _, r in stata_rob.iterrows():
        chk = str(r["check"]).replace("_", r"\_")
        raw_omit = r["omitted_region"]
        omit = "---" if pd.isna(raw_omit) or str(raw_omit).strip() in ("", "None", "nan") else str(raw_omit).replace("&", r"\&")
        ci_str = f"[{r['ci_lo']:.3f}, {r['ci_hi']:.3f}]"
        stata_rows.append(
            f"{chk} & {omit} & {r['coef']:+.4f} & {r['se']:.4f} & {r['pval']:.3f} & {ci_str} & {r['r2_w']:.3f} / {int(r['n_obs']):,} \\\\"
        )

    lomo_rows = []
    for _, r in lomo_df.iterrows():
        mr = str(r["omitted_macro_region"]).replace("&", r"\&")
        lomo_rows.append(
            f"{mr} & {int(r['remaining_territories'])} & {r['remaining_pop_billions']:.3f} & {r['pw_sjfsi']:.4f} & {r['pw_affordability_pct']:.2f} & {r['pw_boundaries']:.4f} & {int(r['corridor_territories'])} & \\${r['remaining_tc_trillion_usd']:.3f}T \\\\"
        )

    admin_rows = []
    for d in sorted(snap3["admin1"]["dispersion"], key=lambda x: str(x["country_name"])):
        cn = str(d["country_name"]).replace("&", r"\&")
        top_r = str(d["top_region"]).replace("&", r"\&")
        bot_r = str(d["bottom_region"]).replace("&", r"\&")
        admin_rows.append(
            f"{cn} ({d['iso3']}) & 8 & {d['min_sjfsi']:.3f} & {d['max_sjfsi']:.3f} & {d['spread_sjfsi']:.3f} & {top_r} & {bot_r} \\\\"
        )

    art_rows = []
    for fname, meta in manifest["parquet_artifacts"].items():
        ftex = fname.replace("_", r"\_")
        art_rows.append(f"{ftex} & {meta['rows']:,} & {meta['bytes']:,} & \\texttt{{{meta['sha256'][:16]}...}} \\\\")

    reps = {
        "@@MAX_RHAT@@": f"{float(bay['rhat'].max()):.4f}",
        "@@MRIO_RHO@@": f"{float(manifest['mrio_spectral_radius']):.4f}",
        "@@R_DIFF_Q@@": f"{float(r_par['max_abs_diff_quality_pillar']):.2e}",
        "@@ST_DIFF_Q@@": f"{float(st_par['max_diff_q_pillar']):.2e}",
        "@@SR_R2@@": f"{float(snap3['shockReplay']['r2_oos']):.3f}",
        "@@SR_HIT@@": f"{float(snap3['shockReplay']['spike_hit_rate_pct']):.1f}",
        "@@ADM_N@@": str(int(snap3["admin1"]["admin1_count"])),
        "@@ADM_COUNTRIES@@": str(len(snap3["admin1"]["dispersion"])),
        "@@PARAM_ROWS@@": "\n".join(param_rows),
        "@@AGG_ROWS@@": "\n".join(agg_rows),
        "@@STATA_ROB_ROWS@@": "\n".join(stata_rows),
        "@@LOMO_ROWS@@": "\n".join(lomo_rows),
        "@@ADMIN_ROWS@@": "\n".join(admin_rows),
        "@@ARTIFACT_ROWS@@": "\n".join(art_rows),
    }

    tex = SI_TEMPLATE
    for k, v in reps.items():
        tex = tex.replace(k, v)
    assert "@@" not in tex, "Unreplaced placeholder detected in SI template!"

    out_path = ROOT_DIR / "manuscript" / "veritroph_nature_food_SI.tex"
    out_path.write_text(tex, encoding="utf-8")
    return out_path


if __name__ == "__main__":
    p = build_supplementary_tex()
    print("Wrote", p)
