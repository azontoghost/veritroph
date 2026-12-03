# ==============================================================================
# VERITROPH 3.0 — Reproducible Polyglot Food Systems Pipeline
# Executes: Python ETL -> R Bayesian MCMC & Network -> Python 96x96 MRIO
#           -> R & Stata Parity -> Frontier 3.0 -> 300-DPI Figures
#           -> Multi-Journal PDFs -> Web Build -> Pytest Verification
# ==============================================================================

PYTHON ?= python
RSCRIPT ?= "C:\Program Files\R\R-4.5.2\bin\Rscript.exe"
STATA ?= "C:\Program Files\Stata17\StataMP-64.exe"
PYTHONPATH_ENV = PYTHONPATH=python

.PHONY: all etl bayesian model r_verify stata frontier robustness figures manuscript supplementary joss r-pkg-check verify-git-hygiene web-build test

all: etl bayesian model r_verify stata frontier robustness figures manuscript supplementary joss r-pkg-check verify-git-hygiene web-build test

etl:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.etl

bayesian:
	$(RSCRIPT) r/01_bayesian_flw_imputation.R .
	$(RSCRIPT) r/02_spatial_and_network_shocks.R .

model:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.model

r_verify:
	$(RSCRIPT) r/03_cross_lang_verify.R .

stata:
	cd stata && $(STATA) /e do 01_causal_tca_policy.do
	cd stata && $(STATA) /e do 02_verify_parity.do
	cd stata && $(STATA) /e do 03_robustness_checks.do

frontier:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.run_frontier

robustness:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.robustness

figures:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.figures

manuscript:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.build_manuscript
	cd manuscript && pdflatex -interaction=nonstopmode veritroph_nature_food.tex && pdflatex -interaction=nonstopmode veritroph_nature_food.tex

supplementary:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.build_supplementary
	cd manuscript && pdflatex -interaction=nonstopmode veritroph_nature_food_SI.tex && pdflatex -interaction=nonstopmode veritroph_nature_food_SI.tex

joss:
	$(PYTHONPATH_ENV) $(PYTHON) -m veritroph.build_companion_papers

r-pkg-check:
	$(RSCRIPT) r_pkg/veritrophR/tests/smoke_test.R .

verify-git-hygiene:
	$(PYTHON) scripts/verify_code_only_repo.py

web-build:
	npm run lint && npm run build

test:
	$(PYTHONPATH_ENV) pytest -v tests/
