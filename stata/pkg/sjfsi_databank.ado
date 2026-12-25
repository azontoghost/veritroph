*! version 3.0.0 02dec2026 VERITROPH 3.0 SJ-FSI & True Cost Accounting Databank Loader
*! Author: Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana)
*! Email: asumadusarkodiesamuel@yahoo.com | ORCID: https://orcid.org/0000-0001-5035-5983

program define sjfsi_databank, rclass
    version 17.0
    syntax , FILE(string) [TABLE(string) REGION(string) YEAR(integer 0) CLEAR]

    if "`table'" == "" local table "panel"
    if !inlist("`table'", "panel", "regional2024", "commodity", "spa") {
        di as error "table() must be one of: panel, regional2024, commodity, spa"
        exit 198
    }

    local ext = lower(substr("`file'", -4, 4))
    if "`ext'" == ".dta" {
        use "`file'", `clear'
    }
    else {
        import delimited using "`file'", `clear' varnames(1) encoding(utf8)
    }

    if "`region'" != "" {
        capture confirm string variable iso3
        if !_rc {
            keep if iso3 == upper("`region'")
        }
        else {
            capture confirm string variable consumer_iso3
            if !_rc keep if consumer_iso3 == upper("`region'")
        }
    }

    if `year' > 0 {
        capture confirm numeric variable year
        if !_rc keep if year == `year'
    }

    * Apply publication variable labels when present
    capture label variable iso3 "ISO-3166-1 alpha-3 territory code"
    capture label variable sjfsi "Safe & Just Food Sustainability Index (0-1)"
    capture label variable pillar_affordability "Healthy Diet Affordability Pillar A (0-1)"
    capture label variable pillar_boundaries "9-Planetary-Boundary Compliance Pillar B (0-1)"
    capture label variable pillar_quality "Nutritional Adequacy & Retention Pillar Q (0-1)"
    capture label variable nlf_days_pc "Deficiency-Weighted Nutrient-Loss Footprint (days/cap/yr)"
    capture label variable flw_kg_pc "Total Farm-to-Fork Food Loss & Waste (kg/cap/yr)"
    capture label variable tc_flw_bn_usd "Total True Cost of Food Loss & Waste (USD Billion)"
    capture label variable telecoupled_risk_score "R Network Telecoupled Shock Vulnerability (0-100)"
    capture label variable cold_chain_idx "Cold-Chain Infrastructure Maturity Index (0-1)"
    capture label variable fert_shock_exposure "Fertilizer Import Shock Exposure"
    capture label variable climate_shock_exposure "El Nino Climate Shock Exposure"

    quietly count
    local nobs = r(N)
    return scalar N = `nobs'

    capture confirm numeric variable sjfsi
    if !_rc & `nobs' > 0 {
        quietly summarize sjfsi
        return scalar mean_sjfsi = r(mean)
    }
    capture confirm numeric variable nlf_days_pc
    if !_rc & `nobs' > 0 {
        quietly summarize nlf_days_pc
        return scalar mean_nlf = r(mean)
    }
    capture confirm numeric variable tc_flw_bn_usd
    if !_rc & `nobs' > 0 {
        quietly summarize tc_flw_bn_usd
        return scalar total_tc_flw_bn = r(sum)
    }

    di as text "[VERITROPH 3.0 Stata] Loaded table=`table' (`nobs' observations)."
end
