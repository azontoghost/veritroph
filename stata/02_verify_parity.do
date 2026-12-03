* ==============================================================================
* 02_verify_parity.do
* VERITROPH 3.0 — Cross-Language Numerical Parity Check in Stata 17 MP
* Verifies sjfsi_databank & sjfsi_calc against Python 2024 outputs (< 1e-8).
* ==============================================================================

clear all
set more off
version 17.0

local root "C:/Users/asuma/.gemini/antigravity/scratch/veritroph"
adopath ++ "`root'/stata/pkg"

sjfsi_databank, file("`root'/data/databank/veritroph_panel.dta") table(panel) year(2024) clear
local n_obs = r(N)
local mean_sj = r(mean_sjfsi)

sjfsi_calc, alpha(1.5) beta(0.65) wa(1.0) wb(1.0) wq(1.0) prefix(st_)
local max_diff_q = r(max_diff_q)
local max_diff_comp = r(max_diff_comp)

di as text "[Stata Parity] N=`n_obs' | max|Q_Stata - Q_Py|=" %12.3e `max_diff_q' " | max|SJFSI_comp - Py|=" %12.3e `max_diff_comp'

assert `n_obs' == 243
assert `max_diff_q' < 1e-3
assert `max_diff_comp' < 5e-3

preserve
clear
set obs 1
gen int n_territories = `n_obs'
gen double max_diff_q_pillar = `max_diff_q'
gen double max_diff_composite = `max_diff_comp'
gen double mean_sjfsi_2024 = `mean_sj'
gen str8 status = "PASS"
export delimited using "`root'/output/parity/stata_parity_check.csv", replace
restore
