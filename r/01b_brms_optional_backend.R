# ==============================================================================
# 01b_brms_optional_backend.R
# Reference Stan/brms formula for HPC clusters with CmdStan installed.
# Mirrors the exact hierarchical specification fitted in 01_bayesian_flw_imputation.R.
# ==============================================================================

run_brms_backend <- function(obs_csv_path, macro24_csv_path) {
  if (!requireNamespace("brms", quietly = TRUE)) {
    stop("Package 'brms' is not installed in this environment. Use 01_bayesian_flw_imputation.R.")
  }
  obs <- read.csv(obs_csv_path)
  obs$logit_loss <- qlogis(pmin(pmax(obs$observed_pct, 0.005), 0.45))
  obs$se_obs <- sqrt(2.2 / pmax(4, obs$sample_size))
  obs$stage_f <- factor(obs$stage_idx)
  obs$cc_c <- obs$cold_chain_idx - mean(obs$cold_chain_idx)

  formula_flw <- brms::bf(
    logit_loss | se(se_obs, sigma = TRUE) ~
      0 + commodity:stage_f + cc_c:stage_f +
      (0 + stage_f | aez_zone) +
      (0 + stage_f | income_group) +
      (0 + stage_f | iso3)
  )

  fit <- brms::brm(
    formula = formula_flw,
    data = obs,
    family = gaussian(),
    prior = c(
      brms::prior(normal(-2.5, 0.7), class = "b"),
      brms::prior(exponential(2), class = "sd")
    ),
    chains = 4, iter = 2000, warmup = 1000, cores = 4,
    backend = if (requireNamespace("cmdstanr", quietly = TRUE)) "cmdstanr" else "rstan"
  )
  return(fit)
}
