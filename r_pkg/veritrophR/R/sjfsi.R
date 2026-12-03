#' Compute Lognormal Healthy-Diet Affordability (Pillar A)
#'
#' @param mean_income Numeric vector of mean disposable household income (USD).
#' @param gini Numeric vector of Gini coefficients in (0, 1).
#' @param phd_cost Numeric vector of annual Planetary Health Diet basket cost (USD).
#' @param theta Maximum sustainable food expenditure share (default 0.52).
#' @return Numeric vector of affordable household shares in [0.005, 0.995].
#' @export
compute_lognormal_affordability <- function(mean_income, gini, phd_cost, theta = 0.52) {
  g_c <- pmin(0.72, pmax(0.18, gini))
  sigma <- pmax(0.15, sqrt(2.0) * stats::qnorm((1.0 + g_c) / 2.0))
  mu <- log(pmax(1.0, mean_income)) - 0.5 * (sigma^2)
  z <- (log(pmax(1.0, phd_cost / theta)) - mu) / sigma
  pmin(0.995, pmax(0.005, 1.0 - stats::pnorm(z)))
}

#' Compute Nine-Boundary Safe & Just Food Sustainability Index (SJ-FSI)
#'
#' @param df Data frame containing pillar_affordability, baseline_mar, retention_ratio,
#'   and per-capita boundary columns b_<boundary>_pc.
#' @param alpha Convex overshoot penalty exponent (default 1.5).
#' @param beta Nutritional adequacy vs retention weight (default 0.65).
#' @param weights Numeric length-3 vector (w_A, w_B, w_Q).
#' @return Data frame with safe_b, qual_q, and sjfsi columns.
#' @export
compute_sjfsi <- function(df, alpha = 1.5, beta = 0.65, weights = c(1.0, 1.0, 1.0)) {
  boundaries <- c(
    "ghg", "cropland", "blueWater", "npRunoff", "biodiversity",
    "novelEntities", "oceanAcidification", "aerosolLoading", "ozoneDepletion"
  )
  safe_pc <- c(620.0, 1625.0, 312.0, 11.2, 1.0, 420.0, 185.0, 1250.0, 14.0)
  gammas  <- c(1.35, 1.05, 1.15, 1.25, 1.20, 1.10, 1.00, 0.95, 1.05)

  fp_mat <- as.matrix(df[, paste0("b_", boundaries, "_pc"), drop = FALSE])
  safe_mat <- matrix(safe_pc, nrow = nrow(fp_mat), ncol = length(boundaries), byrow = TRUE)
  gamma_mat <- matrix(gammas, nrow = nrow(fp_mat), ncol = length(boundaries), byrow = TRUE)

  rel_over <- pmax(0.0, (fp_mat - safe_mat) / safe_mat)
  safe_b <- exp(-rowMeans(gamma_mat * (rel_over^alpha)))
  qual_q <- (pmin(1.0, pmax(0.01, df$baseline_mar))^beta) *
            (pmin(1.0, pmax(0.01, df$retention_ratio))^(1.0 - beta))

  w_sum <- sum(weights)
  sjfsi <- ((pmax(1e-4, df$pillar_affordability)^weights[1]) *
            (pmax(1e-4, safe_b)^weights[2]) *
            (pmax(1e-4, qual_q)^weights[3]))^(1.0 / w_sum)

  data.frame(safe_b = safe_b, qual_q = qual_q, sjfsi = sjfsi)
}
