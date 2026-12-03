# ==============================================================================
# 02_spatial_and_network_shocks.R
# VERITROPH 3.0 — Telecoupled Trade Network & Shock Propagation Model (R)
# Computes Katz-Bonacich import vulnerability, fertilizer-corridor systemic risk,
# and Black Sea / El Nino composite shock multipliers across all 243 territories.
# ==============================================================================

args <- commandArgs(trailingOnly = TRUE)
root_dir <- if (length(args) >= 1) args[1] else "C:/Users/asuma/.gemini/antigravity/scratch/veritroph"

databank_dir <- file.path(root_dir, "data", "databank")
macro <- read.csv(file.path(databank_dir, "raw_macro_panel.csv"), stringsAsFactors = FALSE)
trade <- read.csv(file.path(databank_dir, "bilateral_trade_shares.csv"), stringsAsFactors = FALSE)
macro24 <- macro[macro$year == 2024, ]
macro24 <- macro24[order(macro24$iso3), ]

hubs <- sort(unique(trade$producer_hub))
n_hubs <- length(hubs)

# Construct 12x12 inter-hub bilateral dependency matrix W_hub (row = consumer hub, col = producer hub)
W_hub <- matrix(0, nrow = n_hubs, ncol = n_hubs, dimnames = list(hubs, hubs))
for (ch in hubs) {
  sub <- trade[trade$consumer_hub == ch & trade$basket == "staples", ]
  for (ph in hubs) {
    vals <- sub$share[sub$producer_hub == ph]
    W_hub[ch, ph] <- if (length(vals) > 0) mean(vals) else 0
  }
  rs <- sum(W_hub[ch, ])
  if (rs > 0) W_hub[ch, ] <- W_hub[ch, ] / rs
}

# Katz-Bonacich network propagation operator: M = (I - rho * W_hub)^(-1)
rho <- 0.42
M_net <- solve(diag(n_hubs) - rho * W_hub)

# Exogenous producer-hub shock vectors:
# 1) Middle East / fertilizer & energy corridor disruption (MENA_HUB, UKR_BLK, CHN)
fert_hub_shock <- setNames(rep(0.15, n_hubs), hubs)
fert_hub_shock["MENA_HUB"] <- 0.88
fert_hub_shock["UKR_BLK"]  <- 0.72
fert_hub_shock["CHN"]      <- 0.48
fert_hub_shock["EU27"]     <- 0.34

# 2) El Nino grain & tropical yield anomaly (BRA, SEA_HUB, ANZ, SSA_HUB, IND)
clim_hub_shock <- setNames(rep(0.18, n_hubs), hubs)
clim_hub_shock["SEA_HUB"]  <- 0.78
clim_hub_shock["BRA"]      <- 0.68
clim_hub_shock["SSA_HUB"]  <- 0.72
clim_hub_shock["ANZ"]      <- 0.64
clim_hub_shock["IND"]      <- 0.58

hub_fert_prop <- as.numeric(M_net %*% fert_hub_shock)
hub_clim_prop <- as.numeric(M_net %*% clim_hub_shock)
names(hub_fert_prop) <- hubs
names(hub_clim_prop) <- hubs

# Map network-propagated systemic risk to all 243 countries using exact bilateral shares
n_iso <- nrow(macro24)
out <- data.frame(
  iso3 = macro24$iso3,
  primary_hub = macro24$primary_hub,
  katz_network_centrality = numeric(n_iso),
  network_fert_spillover = numeric(n_iso),
  network_clim_spillover = numeric(n_iso),
  telecoupled_risk_score = numeric(n_iso),
  stringsAsFactors = FALSE
)

for (i in seq_len(n_iso)) {
  iso <- macro24$iso3[i]
  sub_s <- trade[trade$consumer_iso3 == iso & trade$basket == "staples", ]
  sub_f <- trade[trade$consumer_iso3 == iso & trade$basket == "animal_feed", ]
  w_stap <- setNames(rep(0, n_hubs), hubs)
  w_feed <- setNames(rep(0, n_hubs), hubs)
  w_stap[sub_s$producer_hub] <- sub_s$share
  w_feed[sub_f$producer_hub] <- sub_f$share

  import_openness <- 1.0 - max(w_stap[macro24$primary_hub[i]], 0)
  fert_net <- sum(w_stap * hub_fert_prop) * 0.5 + macro24$fert_import_dep[i] * 0.5
  clim_net <- sum((0.6 * w_stap + 0.4 * w_feed) * hub_clim_prop) * 0.5 + macro24$el_nino_exposure[i] * 0.5
  katz_cent <- sum(w_stap * rowSums(M_net))

  comp_risk <- 100.0 * (0.42 * fert_net + 0.36 * clim_net + 0.22 * import_openness)
  out$katz_network_centrality[i] <- round(katz_cent, 5)
  out$network_fert_spillover[i]  <- round(fert_net, 5)
  out$network_clim_spillover[i]  <- round(clim_net, 5)
  out$telecoupled_risk_score[i]  <- round(min(98.0, max(6.0, comp_risk)), 3)
}

write.csv(out, file.path(databank_dir, "r_network_vulnerability.csv"), row.names = FALSE)
cat(sprintf("[R-Network] Computed telecoupled shock multipliers for %d territories (mean risk = %.2f).\n",
            nrow(out), mean(out$telecoupled_risk_score)))
