* ==============================================================================
* 03_robustness_checks.do
* VERITROPH 3.0 — Econometric Referee-Proofing Suite in Stata 17 MP
*   1) Pre-2020 Placebo DiD Test (years <= 2019, fake treatment >= 2018)
*   2) Winsorized (1%/99%) TWFE Specification on SJ-FSI
*   3) Leave-One-Macro-Region-Out (LOMO) TWFE Jackknife across all 8 regions
* Outputs: output/tables/stata_robustness.csv
* ==============================================================================

clear all
set more off
version 17.0

local root "C:/Users/asuma/.gemini/antigravity/scratch/veritroph"
adopath ++ "`root'/stata/pkg"

sjfsi_databank, file("`root'/data/databank/veritroph_panel.dta") table(panel) clear
xtset iso_id year

bysort iso_id (year): gen double cc_gain = cold_chain_idx[_N] - cold_chain_idx[1]
quietly summarize cc_gain, detail
gen byte treated_cc = (cc_gain >= r(p50))

tempname rob_h
postfile `rob_h' str36 check str36 omitted_region str24 term double coef se tstat pval ci_lo ci_hi double r2_w long n_obs ///
    using "`root'/output/tables/_tmp_rob.dta", replace

* --- 1. Pre-2020 Placebo DiD (Fake Treatment >= 2018 on pre-2020 sample) ---
gen byte fake_post2018 = (year >= 2018)
gen byte placebo_did   = treated_cc * fake_post2018
xtreg sjfsi placebo_did fert_shock_exposure gini log_gdp_ppp i.year if year <= 2019, fe vce(cluster iso_id)
local b  = _b[placebo_did]
local s  = _se[placebo_did]
local t  = `b' / `s'
local p  = 2 * ttail(e(df_r), abs(`t'))
local lo = `b' - invttail(e(df_r), 0.025) * `s'
local hi = `b' + invttail(e(df_r), 0.025) * `s'
post `rob_h' ("Placebo_DiD_Pre2020") ("None") ("placebo_did") (`b') (`s') (`t') (`p') (`lo') (`hi') (`e(r2_w)') (`e(N)')

* --- 2. Winsorized (1% / 99%) TWFE on SJ-FSI ---
_pctile sjfsi, p(1 99)
local p01 = r(r1)
local p99 = r(r2)
gen double sjfsi_w = min(`p99', max(`p01', sjfsi))
xtreg sjfsi_w cold_chain_idx fert_shock_exposure climate_shock_exposure gini log_gdp_ppp i.year, fe vce(cluster iso_id)
local b  = _b[cold_chain_idx]
local s  = _se[cold_chain_idx]
local t  = `b' / `s'
local p  = 2 * ttail(e(df_r), abs(`t'))
local lo = `b' - invttail(e(df_r), 0.025) * `s'
local hi = `b' + invttail(e(df_r), 0.025) * `s'
post `rob_h' ("Winsorized_TWFE_1_99") ("None") ("cold_chain_idx") (`b') (`s') (`t') (`p') (`lo') (`hi') (`e(r2_w)') (`e(N)')

* --- 3. Leave-One-Macro-Region-Out (LOMO) Jackknife across 8 Macro-Regions ---
foreach mr in "Europe & Central Asia" "Sub-Saharan Africa" "Latin America & Caribbean" "Oceania" "Middle East & North Africa" "East & Southeast Asia" "South Asia" "North America" {
    xtreg sjfsi cold_chain_idx fert_shock_exposure climate_shock_exposure gini log_gdp_ppp i.year if macro_region != "`mr'", fe vce(cluster iso_id)
    local b  = _b[cold_chain_idx]
    local s  = _se[cold_chain_idx]
    local t  = `b' / `s'
    local p  = 2 * ttail(e(df_r), abs(`t'))
    local lo = `b' - invttail(e(df_r), 0.025) * `s'
    local hi = `b' + invttail(e(df_r), 0.025) * `s'
    post `rob_h' ("LOMO_Jackknife_TWFE") ("`mr'") ("cold_chain_idx") (`b') (`s') (`t') (`p') (`lo') (`hi') (`e(r2_w)') (`e(N)')
}

postclose `rob_h'
use "`root'/output/tables/_tmp_rob.dta", clear
export delimited using "`root'/output/tables/stata_robustness.csv", replace
erase "`root'/output/tables/_tmp_rob.dta"

di as text "[VERITROPH Stata] Robustness suite exported to output/tables/stata_robustness.csv."
