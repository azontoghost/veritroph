args <- commandArgs(trailingOnly = TRUE)
root_dir <- if (length(args) >= 1) args[1] else "C:/Users/asuma/.gemini/antigravity/scratch/veritroph"

source(file.path(root_dir, "r_pkg", "veritrophR", "R", "sjfsi.R"))
source(file.path(root_dir, "r_pkg", "veritrophR", "R", "bayesian_flw.R"))

df <- read.csv(file.path(root_dir, "data", "databank", "veritroph_regional_2024.csv"))
res <- compute_sjfsi(df)
stopifnot(nrow(res) == 243)
stopifnot(max(abs(res$qual_q - df$pillar_quality)) < 5e-4)

# Verify affordability monotonicity
a_lo <- compute_lognormal_affordability(5000, 0.40, 1200)
a_hi <- compute_lognormal_affordability(5000, 0.40, 2800)
stopifnot(a_lo > a_hi)

cat(sprintf("[veritrophR] Smoke test PASSED (N=%d, max|Q_Rpkg - Q_Py|=%.2e)\n",
            nrow(res), max(abs(res$qual_q - df$pillar_quality))))
