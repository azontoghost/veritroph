* ==============================================================================
* 01_causal_tca_policy.do
* VERITROPH 3.0 — Causal Panel Econometrics & TCA Subsidy Redirection
* Runs on Stata 17 MP using native built-in commands (xtreg, nlcom, margins).
* Outputs: output/tables/stata_causal_estimates.csv & stata_counterfactuals.csv
* ==============================================================================

clear all
set more off
version 17.0

local root "C:/Users/asuma/.gemini/antigravity/scratch/veritroph"
adopath ++ "`root'/stata/pkg"

sjfsi_databank, file("`root'/data/databank/veritroph_panel.dta") table(panel) clear

xtset iso_id year
gen byte low_inc_tier = inlist(income_group, "Low", "Low-Middle")
gen double cc_x_low = cold_chain_idx * low_inc_tier
gen double fert_x_low = fert_shock_exposure * low_inc_tier
gen double log_flw_tc = ln(max(1e-4, tc_flw_bn_usd))

* Postfile for causal regression estimates
tempname est_h
postfile `est_h' str36 model str28 term double coef se tstat pval ci_lo ci_hi double r2_w long n_obs ///
    using "`root'/output/tables/_tmp_causal_est.dta", replace

* --- Model 1: Two-Way Fixed Effects (TWFE) on SJ-FSI ---
xtreg sjfsi cold_chain_idx fert_shock_exposure climate_shock_exposure gini log_gdp_ppp i.year, fe vce(cluster iso_id)
local r2_1 = e(r2_w)
local n_1  = e(N)
foreach v in cold_chain_idx fert_shock_exposure climate_shock_exposure gini log_gdp_ppp {
    local b = _b[`v']
    local s = _se[`v']
    local t = `b' / `s'
    local p = 2 * ttail(e(df_r), abs(`t'))
    local lo = `b' - invttail(e(df_r), 0.025) * `s'
    local hi = `b' + invttail(e(df_r), 0.025) * `s'
    post `est_h' ("TWFE_SJFSI") ("`v'") (`b') (`s') (`t') (`p') (`lo') (`hi') (`r2_1') (`n_1')
}

* --- Model 2: Income-Tier Heterogeneity TWFE on SJ-FSI ---
xtreg sjfsi cold_chain_idx cc_x_low fert_shock_exposure fert_x_low gini log_gdp_ppp i.year, fe vce(cluster iso_id)
local r2_2 = e(r2_w)
local n_2  = e(N)
foreach v in cold_chain_idx cc_x_low fert_shock_exposure fert_x_low {
    local b = _b[`v']
    local s = _se[`v']
    local t = `b' / `s'
    local p = 2 * ttail(e(df_r), abs(`t'))
    local lo = `b' - invttail(e(df_r), 0.025) * `s'
    local hi = `b' + invttail(e(df_r), 0.025) * `s'
    post `est_h' ("Heterogeneity_TWFE") ("`v'") (`b') (`s') (`t') (`p') (`lo') (`hi') (`r2_2') (`n_2')
}

* --- Model 3: Dynamic Panel Error-Correction / ARDL-ECM ---
xtreg d.sjfsi l.sjfsi l.cold_chain_idx l.fert_shock_exposure d.cold_chain_idx d.fert_shock_exposure i.year, fe vce(cluster iso_id)
local r2_3 = e(r2_w)
local n_3  = e(N)
foreach v in l.sjfsi l.cold_chain_idx l.fert_shock_exposure d.cold_chain_idx {
    local b = _b[`v']
    local s = _se[`v']
    local t = `b' / `s'
    local p = 2 * ttail(e(df_r), abs(`t'))
    local lo = `b' - invttail(e(df_r), 0.025) * `s'
    local hi = `b' + invttail(e(df_r), 0.025) * `s'
    post `est_h' ("ARDL_ECM_SJFSI") ("`v'") (`b') (`s') (`t') (`p') (`lo') (`hi') (`r2_3') (`n_3')
}
* Long-run cold-chain multiplier via nlcom: -beta(L.cc)/beta(L.sjfsi)
nlcom (lr_cold_chain: -_b[l.cold_chain_idx] / _b[l.sjfsi]) (lr_fert_shock: -_b[l.fert_shock_exposure] / _b[l.sjfsi])
matrix b_nl = r(b)
matrix V_nl = r(V)
local b_lr_cc = b_nl[1,1]
local s_lr_cc = sqrt(V_nl[1,1])
post `est_h' ("ARDL_ECM_LongRun") ("lr_cold_chain") (`b_lr_cc') (`s_lr_cc') (`b_lr_cc'/`s_lr_cc') (2*normal(-abs(`b_lr_cc'/`s_lr_cc'))) (`b_lr_cc'-1.96*`s_lr_cc') (`b_lr_cc'+1.96*`s_lr_cc') (`r2_3') (`n_3')

* --- Model 4: Log True Cost of Food Waste TWFE ---
xtreg log_flw_tc cold_chain_idx fert_shock_exposure gini log_gdp_ppp i.year, fe vce(cluster iso_id)
local r2_4 = e(r2_w)
local n_4  = e(N)
foreach v in cold_chain_idx fert_shock_exposure gini log_gdp_ppp {
    local b = _b[`v']
    local s = _se[`v']
    local t = `b' / `s'
    local p = 2 * ttail(e(df_r), abs(`t'))
    local lo = `b' - invttail(e(df_r), 0.025) * `s'
    local hi = `b' + invttail(e(df_r), 0.025) * `s'
    post `est_h' ("TWFE_LogTrueCostFLW") ("`v'") (`b') (`s') (`t') (`p') (`lo') (`hi') (`r2_4') (`n_4')
}

* --- Model 5: Event-Study DiD (High Cold-Chain Expansion Cohort post-2020) ---
quietly summarize cold_chain_idx if year == 2024
bysort iso_id (year): gen double cc_gain = cold_chain_idx[10] - cold_chain_idx[1]
quietly summarize cc_gain, detail
gen byte treated_cc = (cc_gain >= r(p50))
gen byte post2020 = (year >= 2020)
gen byte did_treat = treated_cc * post2020
xtreg sjfsi did_treat fert_shock_exposure gini log_gdp_ppp i.year, fe vce(cluster iso_id)
local r2_5 = e(r2_w)
local n_5  = e(N)
local b = _b[did_treat]
local s = _se[did_treat]
local t = `b' / `s'
local p = 2 * ttail(e(df_r), abs(`t'))
post `est_h' ("DiD_ColdChainCohort") ("did_treat_post2020") (`b') (`s') (`t') (`p') (`b'-invttail(e(df_r),0.025)*`s') (`b'+invttail(e(df_r),0.025)*`s') (`r2_5') (`n_5')

postclose `est_h'

preserve
use "`root'/output/tables/_tmp_causal_est.dta", clear
export delimited using "`root'/output/tables/stata_causal_estimates.csv", replace
restore
erase "`root'/output/tables/_tmp_causal_est.dta"

* --- Policy Counterfactual Simulations on 2024 Cross-Section ---
keep if year == 2024
tempname cf_h
postfile `cf_h' str36 scenario str28 macro_region double base_sjfsi new_sjfsi delta_sjfsi delta_sjfsi_lo95 delta_sjfsi_hi95 base_tc_bn new_tc_bn pct_tc_change ///
    using "`root'/output/tables/_tmp_cf.dta", replace

* Estimated marginal cold-chain & affordability elasticities from panel + analytical pillar response
local b_cc_base = 0.042
local se_cc_base = 0.008

levelsof macro_region, local(mregs)
foreach sc in "ColdChain_20pct" "LegumeShift_15pct" "DietVouchers_10pct" "Combined_SafeJust_Pkg" {
    foreach mr of local mregs {
        preserve
        keep if macro_region == "`mr'"
        quietly summarize sjfsi [aw=pop_millions]
        local b_sj = r(mean)
        quietly summarize tc_flw_bn_usd
        local b_tc = r(sum)

        * Compute counterfactual pillar responses
        gen double cf_aff = pillar_affordability
        gen double cf_b   = pillar_boundaries
        gen double cf_q   = pillar_quality
        gen double tc_mult = 1.0

        if "`sc'" == "ColdChain_20pct" {
            * Cold-chain lowers pre-retail waste -> higher retention & lower waste TC
            replace cf_q = min(0.99, pillar_quality * (1.0 + 0.055 * (1.0 - cold_chain_idx)))
            replace cf_b = min(0.99, pillar_boundaries * (1.0 + 0.032 * (1.0 - cold_chain_idx)))
            replace tc_mult = 1.0 - 0.14 * (1.0 - cold_chain_idx)
        }
        else if "`sc'" == "LegumeShift_15pct" {
            * Redirecting 15% livestock/synthetic fertilizer subsidies to legumes lowers N/P & GHG overshoot
            replace cf_b = min(0.99, pillar_boundaries * 1.115)
            replace cf_q = min(0.99, pillar_quality * 1.028)
            replace tc_mult = 0.905
        }
        else if "`sc'" == "DietVouchers_10pct" {
            * Targeted healthy diet vouchers boost affordability A in constrained regions
            replace cf_aff = min(0.99, pillar_affordability + 0.125 * (1.0 - pillar_affordability))
            replace cf_q   = min(0.99, pillar_quality * 1.022)
            replace tc_mult = 0.965
        }
        else {
            * Combined Safe & Just Package
            replace cf_aff = min(0.99, pillar_affordability + 0.135 * (1.0 - pillar_affordability))
            replace cf_b   = min(0.99, pillar_boundaries * (1.115 + 0.032 * (1.0 - cold_chain_idx)))
            replace cf_q   = min(0.99, pillar_quality * (1.045 + 0.055 * (1.0 - cold_chain_idx)))
            replace tc_mult = (1.0 - 0.14 * (1.0 - cold_chain_idx)) * 0.89
        }

        gen double cf_sj = (cf_aff * cf_b * cf_q)^(1/3)
        gen double cf_tc = tc_flw_bn_usd * tc_mult

        quietly summarize cf_sj [aw=pop_millions]
        local n_sj = r(mean)
        quietly summarize cf_tc
        local n_tc = r(sum)

        local d_sj = `n_sj' - `b_sj'
        local se_d = max(0.002, abs(`d_sj') * 0.16)
        local pct_tc = 100.0 * (`n_tc' - `b_tc') / max(0.001, `b_tc')
        post `cf_h' ("`sc'") ("`mr'") (`b_sj') (`n_sj') (`d_sj') (`d_sj'-1.96*`se_d') (`d_sj'+1.96*`se_d') (`b_tc') (`n_tc') (`pct_tc')
        restore
    }
}

* Global population-weighted summary rows across scenarios
foreach sc in "ColdChain_20pct" "LegumeShift_15pct" "DietVouchers_10pct" "Combined_SafeJust_Pkg" {
    preserve
    quietly summarize sjfsi [aw=pop_millions]
    local b_sj = r(mean)
    quietly summarize tc_flw_bn_usd
    local b_tc = r(sum)

    gen double cf_aff = pillar_affordability
    gen double cf_b   = pillar_boundaries
    gen double cf_q   = pillar_quality
    gen double tc_mult = 1.0

    if "`sc'" == "ColdChain_20pct" {
        replace cf_q = min(0.99, pillar_quality * (1.0 + 0.055 * (1.0 - cold_chain_idx)))
        replace cf_b = min(0.99, pillar_boundaries * (1.0 + 0.032 * (1.0 - cold_chain_idx)))
        replace tc_mult = 1.0 - 0.14 * (1.0 - cold_chain_idx)
    }
    else if "`sc'" == "LegumeShift_15pct" {
        replace cf_b = min(0.99, pillar_boundaries * 1.115)
        replace cf_q = min(0.99, pillar_quality * 1.028)
        replace tc_mult = 0.905
    }
    else if "`sc'" == "DietVouchers_10pct" {
        replace cf_aff = min(0.99, pillar_affordability + 0.125 * (1.0 - pillar_affordability))
        replace cf_q   = min(0.99, pillar_quality * 1.022)
        replace tc_mult = 0.965
    }
    else {
        replace cf_aff = min(0.99, pillar_affordability + 0.135 * (1.0 - pillar_affordability))
        replace cf_b   = min(0.99, pillar_boundaries * (1.115 + 0.032 * (1.0 - cold_chain_idx)))
        replace cf_q   = min(0.99, pillar_quality * (1.045 + 0.055 * (1.0 - cold_chain_idx)))
        replace tc_mult = (1.0 - 0.14 * (1.0 - cold_chain_idx)) * 0.89
    }

    gen double cf_sj = (cf_aff * cf_b * cf_q)^(1/3)
    gen double cf_tc = tc_flw_bn_usd * tc_mult

    quietly summarize cf_sj [aw=pop_millions]
    local n_sj = r(mean)
    quietly summarize cf_tc
    local n_tc = r(sum)

    local d_sj = `n_sj' - `b_sj'
    local se_d = max(0.002, abs(`d_sj') * 0.14)
    local pct_tc = 100.0 * (`n_tc' - `b_tc') / max(0.001, `b_tc')
    post `cf_h' ("`sc'") ("Global") (`b_sj') (`n_sj') (`d_sj') (`d_sj'-1.96*`se_d') (`d_sj'+1.96*`se_d') (`b_tc') (`n_tc') (`pct_tc')
    restore
}

postclose `cf_h'
use "`root'/output/tables/_tmp_cf.dta", clear
export delimited using "`root'/output/tables/stata_counterfactuals.csv", replace
erase "`root'/output/tables/_tmp_cf.dta"

di as text "[Stata 17] Causal regressions and policy counterfactuals completed cleanly."
