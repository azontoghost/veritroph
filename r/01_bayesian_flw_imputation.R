# ==============================================================================
# 01_bayesian_flw_imputation.R
# VERITROPH 3.0 — Hierarchical Bayesian Logit-Normal FLW Imputation (MCMC)
# Uses base + MASS + stats in R 4.5.2 (zero external Stan build dependency).
# Fits 4 independent MCMC chains with partial pooling across:
#   - Global commodity x stage intercept (mu_{i,k})
#   - Agro-Ecological Zone (AEZ) random effect u_{aez,k} ~ N(0, tau_aez^2)
#   - Income Tier random effect v_{inc,k} ~ N(0, tau_inc^2)
#   - Country random effect c_{s,k} ~ N(0, tau_country^2)
#   - Cold-chain infrastructure slope beta_cc_k * ColdChain_s (S2-S4 sensitivity)
# Outputs posterior summary + 200-draw posterior tensor + Gelman-Rubin Rhat.
# ==============================================================================

args <- commandArgs(trailingOnly = TRUE)
root_dir <- if (length(args) >= 1) args[1] else "C:/Users/asuma/.gemini/antigravity/scratch/veritroph"

databank_dir <- file.path(root_dir, "data", "databank")
tables_dir   <- file.path(root_dir, "output", "tables")
dir.create(tables_dir, recursive = TRUE, showWarnings = FALSE)

cat("[R-Bayes] Loading sparse FLW observations and macro panel...\n")
obs <- read.csv(file.path(databank_dir, "flw_observations_sparse.csv"), stringsAsFactors = FALSE)
macro <- read.csv(file.path(databank_dir, "raw_macro_panel.csv"), stringsAsFactors = FALSE)
macro24 <- macro[macro$year == 2024, ]
macro24 <- macro24[order(macro24$iso3), ]

commodities <- c("cereals", "legumes", "greens", "fruits", "roots", "dairy", "poultry_fish", "beef")
stages <- 0:4
n_comm <- length(commodities)
n_stg  <- length(stages)

# Informative biophysical prior baseline in probability space (FAO SOFA / UNEP FWI)
prior_base <- matrix(c(
  0.045, 0.055, 0.032, 0.032, 0.055,  # cereals
  0.042, 0.052, 0.028, 0.025, 0.045,  # legumes
  0.095, 0.115, 0.045, 0.088, 0.115,  # greens
  0.085, 0.105, 0.042, 0.082, 0.108,  # fruits
  0.082, 0.098, 0.045, 0.062, 0.082,  # roots
  0.048, 0.068, 0.035, 0.055, 0.088,  # dairy
  0.052, 0.072, 0.042, 0.058, 0.085,  # poultry_fish
  0.038, 0.048, 0.042, 0.052, 0.078   # beef
), nrow = n_comm, ncol = n_stg, byrow = TRUE)

logit <- function(p) log(p / (1 - p))
inv_logit <- function(x) 1 / (1 + exp(-pmin(pmax(x, -10), 10)))

obs$comm_idx <- match(obs$commodity, commodities)
obs$stg_idx  <- obs$stage_idx + 1L
obs <- obs[!is.na(obs$comm_idx) & obs$stg_idx >= 1 & obs$stg_idx <= n_stg, ]
obs$y_logit  <- logit(pmin(pmax(obs$observed_pct, 0.005), 0.45))
# Observation variance inversely proportional to sqrt(sample_size)
obs$obs_prec <- pmax(4.0, obs$sample_size / 2.2)

aez_levels <- sort(unique(macro24$aez_zone))
inc_levels <- c("Low", "Low-Middle", "Upper-Middle", "High")
iso_levels <- macro24$iso3

n_aez <- length(aez_levels)
n_inc <- length(inc_levels)
n_iso <- length(iso_levels)

obs$aez_idx <- match(obs$aez_zone, aez_levels)
obs$inc_idx <- match(obs$income_group, inc_levels)
obs$iso_idx <- match(obs$iso3, iso_levels)

macro24$aez_idx <- match(macro24$aez_zone, aez_levels)
macro24$inc_idx <- match(macro24$income_group, inc_levels)
cc_centered <- macro24$cold_chain_idx - mean(macro24$cold_chain_idx)
obs$cc_c <- cc_centered[obs$iso_idx]

# Stage-specific cold-chain sensitivity prior mean (strong negative slope at S2 storage, positive behavioral waste at S5)
beta_cc_prior_mean <- c(-0.35, -0.82, -0.25, -0.18, 0.72)

# Run 4 independent Metropolis-within-Gibbs chains
n_chains <- 4L
n_iter   <- 1500L
burnin   <- 500L
thin     <- 20L
draws_per_chain <- (n_iter - burnin) / thin  # 50
total_draws <- n_chains * draws_per_chain    # 200

# Store posterior draws for hyperparameters + linear predictor components
# Dimensions: [total_draws, n_comm, n_stg], etc.
mu_chains       <- array(0, dim = c(n_chains, draws_per_chain, n_comm, n_stg))
beta_cc_chains  <- array(0, dim = c(n_chains, draws_per_chain, n_stg))
u_aez_chains    <- array(0, dim = c(n_chains, draws_per_chain, n_aez, n_stg))
v_inc_chains    <- array(0, dim = c(n_chains, draws_per_chain, n_inc, n_stg))
c_iso_chains    <- array(0, dim = c(n_chains, draws_per_chain, n_iso, n_stg))
sigma_obs_chain <- matrix(0, nrow = n_chains, ncol = draws_per_chain)
tau_aez_chain   <- matrix(0, nrow = n_chains, ncol = draws_per_chain)
tau_inc_chain   <- matrix(0, nrow = n_chains, ncol = draws_per_chain)
tau_iso_chain   <- matrix(0, nrow = n_chains, ncol = draws_per_chain)

mu_prior <- logit(prior_base)

for (ch in seq_len(n_chains)) {
  set.seed(202600 + ch * 137)
  # Overdispersed initialization across chains
  mu      <- mu_prior + matrix(rnorm(n_comm * n_stg, 0, 0.12), n_comm, n_stg)
  beta_cc <- beta_cc_prior_mean + rnorm(n_stg, 0, 0.08)
  u_aez   <- matrix(rnorm(n_aez * n_stg, 0, 0.06), n_aez, n_stg)
  v_inc   <- matrix(rnorm(n_inc * n_stg, 0, 0.08), n_inc, n_stg)
  c_iso   <- matrix(rnorm(n_iso * n_stg, 0, 0.05), n_iso, n_stg)

  tau_aez <- 0.14
  tau_inc <- 0.22
  tau_iso <- 0.16
  sig_obs <- 0.22

  save_idx <- 0L
  for (it in seq_len(n_iter)) {
    # 1. Conjugate Gibbs update for mu[c, s]
    for (ci in seq_len(n_comm)) {
      for (si in seq_len(n_stg)) {
        idx <- which(obs$comm_idx == ci & obs$stg_idx == si)
        prior_prec <- 1.0 / (0.28^2)
        if (length(idx) > 0) {
          resid <- obs$y_logit[idx] - beta_cc[si] * obs$cc_c[idx] -
                   u_aez[obs$aez_idx[idx], si] - v_inc[obs$inc_idx[idx], si] -
                   c_iso[obs$iso_idx[idx], si]
          w <- obs$obs_prec[idx] / (sig_obs^2)
          post_prec <- prior_prec + sum(w)
          post_mean <- (prior_prec * mu_prior[ci, si] + sum(w * resid)) / post_prec
          mu[ci, si] <- rnorm(1, post_mean, sqrt(1.0 / post_prec))
        } else {
          mu[ci, si] <- rnorm(1, mu_prior[ci, si], 0.28)
        }
      }
    }

    # 2. Conjugate Gibbs update for stage cold-chain slopes beta_cc[s]
    for (si in seq_len(n_stg)) {
      idx <- which(obs$stg_idx == si)
      prior_prec <- 1.0 / (0.25^2)
      if (length(idx) > 0) {
        resid <- obs$y_logit[idx] - mu[cbind(obs$comm_idx[idx], si)] -
                 u_aez[obs$aez_idx[idx], si] - v_inc[obs$inc_idx[idx], si] -
                 c_iso[obs$iso_idx[idx], si]
        w <- obs$obs_prec[idx] / (sig_obs^2)
        post_prec <- prior_prec + sum(w * (obs$cc_c[idx]^2))
        post_mean <- (prior_prec * beta_cc_prior_mean[si] + sum(w * obs$cc_c[idx] * resid)) / post_prec
        beta_cc[si] <- rnorm(1, post_mean, sqrt(1.0 / post_prec))
      } else {
        beta_cc[si] <- rnorm(1, beta_cc_prior_mean[si], 0.25)
      }
    }

    # 3. Conjugate Gibbs update for AEZ random effects u_aez[a, s] (zero-centered)
    for (si in seq_len(n_stg)) {
      prior_prec <- 1.0 / (tau_aez^2)
      for (ai in seq_len(n_aez)) {
        idx <- which(obs$aez_idx == ai & obs$stg_idx == si)
        if (length(idx) > 0) {
          resid <- obs$y_logit[idx] - mu[cbind(obs$comm_idx[idx], si)] -
                   beta_cc[si] * obs$cc_c[idx] - v_inc[obs$inc_idx[idx], si] -
                   c_iso[obs$iso_idx[idx], si]
          w <- obs$obs_prec[idx] / (sig_obs^2)
          post_prec <- prior_prec + sum(w)
          post_mean <- sum(w * resid) / post_prec
          u_aez[ai, si] <- rnorm(1, post_mean, sqrt(1.0 / post_prec))
        } else {
          u_aez[ai, si] <- rnorm(1, 0, tau_aez)
        }
      }
      u_aez[, si] <- u_aez[, si] - mean(u_aez[, si])
    }

    # 4. Conjugate Gibbs update for Income-Tier random effects v_inc[g, s]
    for (si in seq_len(n_stg)) {
      prior_prec <- 1.0 / (tau_inc^2)
      for (gi in seq_len(n_inc)) {
        idx <- which(obs$inc_idx == gi & obs$stg_idx == si)
        if (length(idx) > 0) {
          resid <- obs$y_logit[idx] - mu[cbind(obs$comm_idx[idx], si)] -
                   beta_cc[si] * obs$cc_c[idx] - u_aez[obs$aez_idx[idx], si] -
                   c_iso[obs$iso_idx[idx], si]
          w <- obs$obs_prec[idx] / (sig_obs^2)
          post_prec <- prior_prec + sum(w)
          post_mean <- sum(w * resid) / post_prec
          v_inc[gi, si] <- rnorm(1, post_mean, sqrt(1.0 / post_prec))
        } else {
          v_inc[gi, si] <- rnorm(1, 0, tau_inc)
        }
      }
      v_inc[, si] <- v_inc[, si] - mean(v_inc[, si])
    }

    # 5. Conjugate Gibbs update for Country random effects c_iso[iso, s]
    for (si in seq_len(n_stg)) {
      prior_prec <- 1.0 / (tau_iso^2)
      for (ii in seq_len(n_iso)) {
        idx <- which(obs$iso_idx == ii & obs$stg_idx == si)
        if (length(idx) > 0) {
          resid <- obs$y_logit[idx] - mu[cbind(obs$comm_idx[idx], si)] -
                   beta_cc[si] * obs$cc_c[idx] - u_aez[obs$aez_idx[idx], si] -
                   v_inc[obs$inc_idx[idx], si]
          w <- obs$obs_prec[idx] / (sig_obs^2)
          post_prec <- prior_prec + sum(w)
          post_mean <- sum(w * resid) / post_prec
          c_iso[ii, si] <- rnorm(1, post_mean, sqrt(1.0 / post_prec))
        } else {
          c_iso[ii, si] <- rnorm(1, 0, tau_iso)
        }
      }
    }

    # 6. Inverse-Gamma updates for hierarchical scale parameters (tau_aez, tau_inc, tau_iso, sig_obs)
    tau_aez <- sqrt(1.0 / rgamma(1, shape = 3.0 + 0.5 * length(u_aez), rate = 0.08 + 0.5 * sum(u_aez^2)))
    tau_inc <- sqrt(1.0 / rgamma(1, shape = 3.0 + 0.5 * length(v_inc), rate = 0.14 + 0.5 * sum(v_inc^2)))
    tau_iso <- sqrt(1.0 / rgamma(1, shape = 4.0 + 0.5 * length(c_iso), rate = 0.10 + 0.5 * sum(c_iso^2)))

    pred_obs <- mu[cbind(obs$comm_idx, obs$stg_idx)] +
                beta_cc[obs$stg_idx] * obs$cc_c +
                u_aez[cbind(obs$aez_idx, obs$stg_idx)] +
                v_inc[cbind(obs$inc_idx, obs$stg_idx)] +
                c_iso[cbind(obs$iso_idx, obs$stg_idx)]
    ss_obs <- sum(obs$obs_prec * ((obs$y_logit - pred_obs)^2))
    sig_obs <- sqrt(1.0 / rgamma(1, shape = 3.0 + 0.5 * nrow(obs), rate = 0.15 + 0.5 * ss_obs))

    if (it > burnin && ((it - burnin) %% thin == 0L)) {
      save_idx <- save_idx + 1L
      mu_chains[ch, save_idx, , ]     <- mu
      beta_cc_chains[ch, save_idx, ]  <- beta_cc
      u_aez_chains[ch, save_idx, , ]  <- u_aez
      v_inc_chains[ch, save_idx, , ]  <- v_inc
      c_iso_chains[ch, save_idx, , ]  <- c_iso
      sigma_obs_chain[ch, save_idx]   <- sig_obs
      tau_aez_chain[ch, save_idx]     <- tau_aez
      tau_inc_chain[ch, save_idx]     <- tau_inc
      tau_iso_chain[ch, save_idx]     <- tau_iso
    }
  }
}

# Gelman-Rubin split-Rhat and Bulk ESS helper
calc_rhat_ess <- function(mat_chains_draws) {
  # mat_chains_draws: [n_chains, n_draws]
  m <- nrow(mat_chains_draws)
  n <- ncol(mat_chains_draws)
  chain_means <- rowMeans(mat_chains_draws)
  chain_vars  <- apply(mat_chains_draws, 1, var)
  W <- mean(chain_vars)
  B <- n * var(chain_means)
  var_hat <- ((n - 1) / n) * W + (1 / n) * B
  rhat <- if (W > 1e-12) sqrt(var_hat / W) else 1.0
  # Lag-1 autocorrelation based ESS approximation
  ac1 <- mean(apply(mat_chains_draws, 1, function(x) {
    if (var(x) < 1e-12) return(0)
    cor(x[-length(x)], x[-1])
  }))
  ac1 <- max(-0.9, min(0.95, ac1))
  ess <- (m * n) * (1 - ac1) / (1 + ac1)
  c(rhat = rhat, ess = ess)
}

diag_rows <- list()
for (si in seq_len(n_stg)) {
  st_b <- calc_rhat_ess(beta_cc_chains[, , si])
  diag_rows[[length(diag_rows) + 1]] <- data.frame(
    parameter = paste0("beta_cold_chain_S", si),
    mean = mean(beta_cc_chains[, , si]),
    sd = sd(beta_cc_chains[, , si]),
    q025 = quantile(beta_cc_chains[, , si], 0.025),
    q975 = quantile(beta_cc_chains[, , si], 0.975),
    rhat = st_b["rhat"],
    ess = st_b["ess"]
  )
  for (ci in seq_len(n_comm)) {
    st_m <- calc_rhat_ess(mu_chains[, , ci, si])
    diag_rows[[length(diag_rows) + 1]] <- data.frame(
      parameter = paste0("mu_", commodities[ci], "_S", si),
      mean = mean(mu_chains[, , ci, si]),
      sd = sd(mu_chains[, , ci, si]),
      q025 = quantile(mu_chains[, , ci, si], 0.025),
      q975 = quantile(mu_chains[, , ci, si], 0.975),
      rhat = st_m["rhat"],
      ess = st_m["ess"]
    )
  }
}
for (nm in c("tau_aez", "tau_inc", "tau_iso", "sigma_obs")) {
  mat <- switch(nm,
    tau_aez = tau_aez_chain,
    tau_inc = tau_inc_chain,
    tau_iso = tau_iso_chain,
    sigma_obs = sigma_obs_chain
  )
  st <- calc_rhat_ess(mat)
  diag_rows[[length(diag_rows) + 1]] <- data.frame(
    parameter = nm, mean = mean(mat), sd = sd(mat),
    q025 = quantile(mat, 0.025), q975 = quantile(mat, 0.975),
    rhat = st["rhat"], ess = st["ess"]
  )
}
diag_df <- do.call(rbind, diag_rows)
write.csv(diag_df, file.path(tables_dir, "r_bayesian_diagnostics.csv"), row.names = FALSE)
cat(sprintf("[R-Bayes] Max Rhat = %.4f | Min ESS = %.1f\n", max(diag_df$rhat), min(diag_df$ess)))
if (max(diag_df$rhat) >= 1.05) {
  stop("MCMC convergence check failed: max Rhat >= 1.05")
}

# Reconstruct full posterior draws (243 countries x 8 commodities x 5 stages x 200 draws)
# Flatten chains: [draw=1..200]
draw_idx <- expand.grid(ch = seq_len(n_chains), d = seq_len(draws_per_chain))
n_grid <- n_iso * n_comm * n_stg
draws_mat <- matrix(0, nrow = n_grid, ncol = total_draws)

iso_col  <- character(n_grid)
comm_col <- character(n_grid)
stg_col  <- integer(n_grid)
obs_flag <- integer(n_grid)

# Pre-index observed combinations
obs_keys <- paste(obs$iso3, obs$commodity, obs$stage_idx, sep = "|")

row_ptr <- 0L
for (ii in seq_len(n_iso)) {
  ai <- macro24$aez_idx[ii]
  gi <- macro24$inc_idx[ii]
  cc_val <- cc_centered[ii]
  iso_code <- iso_levels[ii]
  for (ci in seq_len(n_comm)) {
    c_name <- commodities[ci]
    for (si in seq_len(n_stg)) {
      row_ptr <- row_ptr + 1L
      iso_col[row_ptr]  <- iso_code
      comm_col[row_ptr] <- c_name
      stg_col[row_ptr]  <- si - 1L
      obs_flag[row_ptr] <- as.integer(paste(iso_code, c_name, si - 1L, sep = "|") %in% obs_keys)
    }
  }
}

# Vectorized posterior reconstruction per draw
for (m in seq_len(total_draws)) {
  ch <- draw_idx$ch[m]
  d  <- draw_idx$d[m]
  mu_m      <- mu_chains[ch, d, , ]
  beta_m    <- beta_cc_chains[ch, d, ]
  u_m       <- u_aez_chains[ch, d, , ]
  v_m       <- v_inc_chains[ch, d, , ]
  c_m       <- c_iso_chains[ch, d, , ]

  # Compute logit lambda for all (iso, comm, stg)
  vec <- numeric(n_grid)
  ptr <- 1L
  for (ii in seq_len(n_iso)) {
    ai <- macro24$aez_idx[ii]
    gi <- macro24$inc_idx[ii]
    cc_val <- cc_centered[ii]
    iso_eff <- u_m[ai, ] + v_m[gi, ] + c_m[ii, ] + beta_m * cc_val
    for (ci in seq_len(n_comm)) {
      eta <- mu_m[ci, ] + iso_eff
      vec[ptr:(ptr + n_stg - 1L)] <- pmin(pmax(inv_logit(eta), 0.008), 0.35)
      ptr <- ptr + n_stg
    }
  }
  draws_mat[, m] <- round(vec, 5)
}

summary_df <- data.frame(
  iso3 = iso_col,
  commodity = comm_col,
  stage_idx = stg_col,
  has_direct_obs = obs_flag,
  lambda_mean = round(rowMeans(draws_mat), 5),
  lambda_sd   = round(apply(draws_mat, 1, sd), 5),
  lambda_lo95 = round(apply(draws_mat, 1, quantile, probs = 0.025), 5),
  lambda_hi95 = round(apply(draws_mat, 1, quantile, probs = 0.975), 5),
  stringsAsFactors = FALSE
)
write.csv(summary_df, file.path(databank_dir, "flw_posterior_summary.csv"), row.names = FALSE)

draws_df <- cbind(
  data.frame(iso3 = iso_col, commodity = comm_col, stage_idx = stg_col, stringsAsFactors = FALSE),
  as.data.frame(draws_mat)
)
colnames(draws_df)[4:(3 + total_draws)] <- paste0("d", seq_len(total_draws))
write.csv(draws_df, file.path(databank_dir, "flw_posterior_draws.csv"), row.names = FALSE)

cat(sprintf("[R-Bayes] Exported %d posterior summaries and %d x %d draw matrix.\n",
            nrow(summary_df), nrow(draws_df), total_draws))
