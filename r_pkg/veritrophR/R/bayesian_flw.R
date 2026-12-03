#' Summarize Bayesian Posterior FLW Draw Matrix
#'
#' @param draws_df Data frame with iso3, commodity, stage_idx and d1..dM draw columns.
#' @return Data frame with posterior mean, sd, and 95% credible intervals.
#' @export
summarize_bayesian_flw <- function(draws_df) {
  dcols <- grep("^d[0-9]+$", names(draws_df), value = TRUE)
  mat <- as.matrix(draws_df[, dcols, drop = FALSE])
  data.frame(
    iso3 = draws_df$iso3,
    commodity = draws_df$commodity,
    stage_idx = draws_df$stage_idx,
    mean = rowMeans(mat),
    sd = apply(mat, 1, stats::sd),
    lo95 = apply(mat, 1, stats::quantile, probs = 0.025),
    hi95 = apply(mat, 1, stats::quantile, probs = 0.975),
    stringsAsFactors = FALSE
  )
}
