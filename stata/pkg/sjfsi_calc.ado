*! version 3.0.0 02dec2026 VERITROPH 3.0 Native 9-Boundary SJ-FSI Calculator
*! Author: Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana)

program define sjfsi_calc, rclass
    version 17.0
    syntax [, ALPHA(real 1.5) BETA(real 0.65) WA(real 1.0) WB(real 1.0) WQ(real 1.0) PREFIX(string)]

    if "`prefix'" == "" local prefix "st_"

    * Verify required inputs exist in memory (accept either camelCase .dta or lowercase .csv names)
    foreach v in pillar_affordability baseline_mar retention_ratio {
        confirm numeric variable `v'
    }

    local b_ghg "b_ghg_pc"
    local b_crop "b_cropland_pc"
    local b_water "b_blueWater_pc"
    capture confirm numeric variable b_blueWater_pc
    if _rc local b_water "b_bluewater_pc"
    local b_np "b_npRunoff_pc"
    capture confirm numeric variable b_npRunoff_pc
    if _rc local b_np "b_nprunoff_pc"
    local b_bio "b_biodiversity_pc"
    local b_nov "b_novelEntities_pc"
    capture confirm numeric variable b_novelEntities_pc
    if _rc local b_nov "b_novelentities_pc"
    local b_ocn "b_oceanAcidification_pc"
    capture confirm numeric variable b_oceanAcidification_pc
    if _rc local b_ocn "b_oceanacidification_pc"
    local b_aer "b_aerosolLoading_pc"
    capture confirm numeric variable b_aerosolLoading_pc
    if _rc local b_aer "b_aerosolloading_pc"
    local b_ozo "b_ozoneDepletion_pc"
    capture confirm numeric variable b_ozoneDepletion_pc
    if _rc local b_ozo "b_ozonedepletion_pc"

    local bvars "`b_ghg' `b_crop' `b_water' `b_np' `b_bio' `b_nov' `b_ocn' `b_aer' `b_ozo'"
    foreach v of local bvars {
        confirm numeric variable `v'
    }

    * Safe spaces & severity weights matching python/veritroph/constants.py & r/03_cross_lang_verify.R
    local s_1 620.0
    local s_2 1625.0
    local s_3 312.0
    local s_4 11.2
    local s_5 1.0
    local s_6 420.0
    local s_7 185.0
    local s_8 1250.0
    local s_9 14.0

    local g_1 1.35
    local g_2 1.05
    local g_3 1.15
    local g_4 1.25
    local g_5 1.20
    local g_6 1.10
    local g_7 1.00
    local g_8 0.95
    local g_9 1.05

    tempvar pen_sum
    quietly gen double `pen_sum' = 0.0
    local k = 1
    foreach bv of local bvars {
        quietly replace `pen_sum' = `pen_sum' + `g_`k'' * (max(0.0, (`bv' - `s_`k'') / `s_`k''))^`alpha'
        local ++k
    }

    capture drop `prefix'safe_b `prefix'qual_q `prefix'sjfsi
    quietly gen double `prefix'safe_b = exp(-`pen_sum' / 9.0)
    quietly gen double `prefix'qual_q = (min(1.0, max(0.01, baseline_mar))^`beta') * ///
                                        (min(1.0, max(0.01, retention_ratio))^(1.0 - `beta'))

    local wtot = `wa' + `wb' + `wq'
    quietly gen double `prefix'sjfsi = ( (pillar_affordability^`wa') * (`prefix'safe_b^`wb') * (`prefix'qual_q^`wq') )^(1.0 / `wtot')

    * Check numerical parity against Python pillar_quality and deterministic composite
    capture confirm numeric variable pillar_quality
    if !_rc {
        tempvar diff_q
        quietly gen double `diff_q' = abs(`prefix'qual_q - pillar_quality)
        quietly summarize `diff_q'
        return scalar max_diff_q = r(max)
    }

    capture confirm numeric variable pillar_boundaries
    capture confirm numeric variable sjfsi
    if !_rc {
        tempvar comp_py diff_comp
        quietly gen double `comp_py' = ((pillar_affordability^`wa') * (pillar_boundaries^`wb') * (pillar_quality^`wq'))^(1.0 / `wtot')
        quietly gen double `diff_comp' = abs(`comp_py' - sjfsi)
        quietly summarize `diff_comp'
        return scalar max_diff_comp = r(max)
    }

    quietly summarize `prefix'sjfsi
    return scalar mean_st_sjfsi = r(mean)
    di as text "[VERITROPH 3.0 Stata] Computed `prefix'safe_b, `prefix'qual_q, `prefix'sjfsi (alpha=`alpha', beta=`beta')."
end
