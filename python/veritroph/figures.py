"""
VERITROPH 3.0 Publication Figure Generator (300 DPI)
Produces 5 cohesive white-background editorial figures from real Parquet/CSV outputs:
  1) fig1_global_sjfsi_equal_earth.png — Equal Earth (EPSG:8857) choropleth of 2024 SJ-FSI
  2) fig2_nine_boundaries_and_flw.png  — 9-Boundary transgression ratios & 5-stage FLW continuum
  3) fig3_tca_shadow_prices_and_nlf.png — True Cost shadow-price decomposition & NLF vs affordability
  4) fig4_mrio_spa_and_stata_policy.png — Bilateral MRIO leakage paths & Stata causal policy impacts
  5) fig5_veritroph_quaids_bnlf_validation.png — QUAIDS fiscal substitution, B-NLF & historical shock replay
"""

from __future__ import annotations

import json
from pathlib import Path

import geopandas as gpd
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.patches import FancyBboxPatch
from pyproj import Transformer
from shapely.geometry import Polygon

from .constants import (
    BOUNDARIES,
    BOUNDARY_SPECS,
    COMMODITIES,
    COMMODITY_LABELS,
    DATA_BANK_DIR,
    DATA_RAW_DIR,
    FIGURES_DIR,
    OUTPUT_TABLES_DIR,
)
from .plotting_style import (
    BG_WHITE,
    BORDER_LIGHT,
    CARD_IVORY,
    GOLD_ACCENT,
    GOLD_RIM,
    INK_MUTED,
    INK_PRIMARY,
    INK_SECONDARY,
    OCEAN_LIGHT,
    SANS_FONTS,
    SERIES_COLORS,
    SERIF_FONTS,
    add_editorial_footer,
    add_editorial_header,
    apply_editorial_rcparams,
    build_sjfsi_cmap,
    style_editorial_axes,
    style_editorial_legend,
)


def _build_equal_earth_rim() -> Polygon:
    """Sample curved Equal Earth (EPSG:8857) globe boundary across lat in [-58, 88.5]."""
    tr = Transformer.from_crs("EPSG:4326", "EPSG:8857", always_xy=True)
    lats_right = np.linspace(-58.0, 88.5, 180)
    lats_left = np.linspace(88.5, -58.0, 180)
    lons_top = np.linspace(180.0, -180.0, 90)
    lons_bot = np.linspace(-180.0, 180.0, 90)

    pts = []
    for lat in lats_right:
        pts.append(tr.transform(180.0, lat))
    for lon in lons_top:
        pts.append(tr.transform(lon, 88.5))
    for lat in lats_left:
        pts.append(tr.transform(-180.0, lat))
    for lon in lons_bot:
        pts.append(tr.transform(lon, -58.0))
    return Polygon(pts).buffer(0)


def generate_fig1_equal_earth(df24: pd.DataFrame, kpis: dict) -> Path:
    """Generate 300-DPI Equal Earth (EPSG:8857) vector map of 2024 SJ-FSI."""
    ne_path = DATA_RAW_DIR / "ne_110m_admin_0_countries.geojson"
    world = gpd.read_file(ne_path)
    if "ISO_A3_EH" in world.columns:
        world["iso_join"] = np.where(world["ISO_A3"] == "-99", world["ISO_A3_EH"], world["ISO_A3"])
    else:
        world["iso_join"] = world["ISO_A3"]

    world = world[world["ISO_A3"] != "ATA"].copy()
    world = world.merge(df24, left_on="iso_join", right_on="iso3", how="left")
    world_eq = world.to_crs("EPSG:8857")
    world_eq["geometry"] = world_eq.geometry.make_valid()

    rim_poly = _build_equal_earth_rim()
    rim_gdf = gpd.GeoDataFrame(geometry=[rim_poly], crs="EPSG:8857")
    world_clipped = gpd.clip(world_eq, rim_gdf)

    fig = plt.figure(figsize=(13.6, 8.2), dpi=300)
    add_editorial_header(
        fig,
        kicker="GLOBAL SAFE & JUST FOOD SYSTEMS OBSERVATORY  |  2024 CROSS-SECTION (N = 243)",
        title="Global geography of the Safe & Just Food Sustainability Index (SJ-FSI)",
        subtitle="Non-compensatory geometric composite of healthy-diet affordability, 9-boundary compliance, and nutrient retention",
        left=0.045,
        right=0.955,
        top=0.945,
        title_size=17.5,
    )

    ax = fig.add_axes([0.04, 0.19, 0.92, 0.66])
    ax.set_axis_off()
    ax.set_facecolor(BG_WHITE)

    # Ocean fill & antique gold rim
    rim_gdf.plot(ax=ax, facecolor=OCEAN_LIGHT, edgecolor="none", zorder=1)
    # Missing territories in soft neutral stone
    world_clipped[world_clipped["sjfsi"].isna()].plot(
        ax=ax, facecolor="#e7e4dc", edgecolor="#94a3b8", linewidth=0.35, zorder=2
    )
    cmap = build_sjfsi_cmap()
    scored = world_clipped[world_clipped["sjfsi"].notna()]
    scored.plot(
        column="sjfsi",
        ax=ax,
        cmap=cmap,
        vmin=0.10,
        vmax=0.65,
        edgecolor="#475569",
        linewidth=0.35,
        zorder=3,
    )
    rim_gdf.boundary.plot(ax=ax, color=GOLD_RIM, linewidth=1.15, zorder=4)

    # Open-ocean hotspot callouts with curved antique gold leader lines
    tr = Transformer.from_crs("EPSG:4326", "EPSG:8857", always_xy=True)
    callouts = [
        ("USA", (-98.0, 39.0), (-150.0, 26.0)),
        ("ETH", (39.5, 9.0), (42.0, -34.0)),
        ("IND", (79.0, 22.0), (96.0, -24.0)),
        ("VNM", (106.0, 15.0), (144.0, 14.0)),
        ("NOR", (10.0, 62.0), (-52.0, 68.0)),
    ]
    df_idx = df24.set_index("iso3")
    for iso, lonlat_target, lonlat_box in callouts:
        if iso not in df_idx.index:
            continue
        r = df_idx.loc[iso]
        tx, ty = tr.transform(lonlat_target[0], lonlat_target[1])
        bx, by = tr.transform(lonlat_box[0], lonlat_box[1])
        txt = f"{r['name']}\nSJ-FSI {r['sjfsi']:.2f} [{r['sjfsi_lo95']:.2f}-{r['sjfsi_hi95']:.2f}]"
        ax.annotate(
            txt,
            xy=(tx, ty),
            xytext=(bx, by),
            fontsize=7.6,
            fontweight="semibold",
            color=INK_PRIMARY,
            ha="center",
            va="center",
            bbox=dict(boxstyle="round,pad=0.32", facecolor=CARD_IVORY, edgecolor=GOLD_RIM, linewidth=0.85),
            arrowprops=dict(arrowstyle="-|>", connectionstyle="arc3,rad=0.18", color=GOLD_ACCENT, lw=1.0),
            zorder=6,
        )

    # 3-Module Bottom Dock: (1) Slim colorbar, (2) Uncertainty/Tier note, (3) Alabaster KPI card
    cax = fig.add_axes([0.06, 0.115, 0.34, 0.022])
    sm = plt.cm.ScalarMappable(cmap=cmap, norm=plt.Normalize(vmin=0.10, vmax=0.65))
    sm._A = []
    cb = fig.colorbar(sm, cax=cax, orientation="horizontal")
    cb.outline.set_edgecolor(BORDER_LIGHT)
    cb.outline.set_linewidth(0.8)
    cb.ax.tick_params(labelsize=8.2, colors=INK_SECONDARY, length=3)
    cb.set_label("SJ-FSI Composite Score (0 = Critical Transgression / Unaffordable, 1 = Optimal Safe & Just)",
                 fontsize=8.3, color=INK_PRIMARY, labelpad=4)

    # Module 2: Pillar Diagnostic Legend Box
    mid_ax = fig.add_axes([0.43, 0.075, 0.24, 0.088])
    mid_ax.set_axis_off()
    mid_ax.add_patch(FancyBboxPatch((0, 0), 1, 1, boxstyle="round,pad=0.02", facecolor=BG_WHITE, edgecolor=BORDER_LIGHT, lw=0.9))
    mid_ax.text(0.06, 0.74, "NON-COMPENSATORY DESIGN", fontsize=7.6, fontweight="bold", color=GOLD_ACCENT)
    mid_ax.text(0.06, 0.46, "High income cannot mask ecological overshoot", fontsize=7.8, color=INK_PRIMARY)
    mid_ax.text(0.06, 0.18, "95% CrIs propagated from R 4-chain MCMC", fontsize=7.5, color=INK_SECONDARY)

    # Module 3: Alabaster 3-Metric Global KPI Card
    kpi_ax = fig.add_axes([0.69, 0.075, 0.265, 0.088])
    kpi_ax.set_axis_off()
    kpi_ax.add_patch(FancyBboxPatch((0, 0), 1, 1, boxstyle="round,pad=0.02", facecolor=CARD_IVORY, edgecolor=GOLD_RIM, lw=0.9))
    kpi_ax.text(0.05, 0.74, "2024 GLOBAL HEADLINES", fontsize=7.6, fontweight="bold", color=GOLD_ACCENT)
    kpi_ax.text(0.05, 0.42, f"Pop-Wtd SJ-FSI: {kpis['popWeightedSjfsi']:.3f}", fontsize=8.4, fontweight="bold", color=INK_PRIMARY)
    kpi_ax.text(0.55, 0.42, f"FLW: {kpis['globalFlwMillionTonnes']:.0f} Mt", fontsize=8.4, fontweight="bold", color=SERIES_COLORS["Prussian"])
    kpi_ax.text(0.05, 0.14, f"True Cost of FLW: ${kpis['globalTrueCostFlwTrillionUsd']:.2f}T/yr", fontsize=8.2, fontweight="semibold", color=SERIES_COLORS["Claret"])

    add_editorial_footer(
        fig,
        "Source: VERITROPH 3.0 Databank (World Bank WDI 2015-2024, EAT-Lancet 2.0 budgets, R MCMC FLW posterior). Equal Earth (EPSG:8857).",
    )

    out_path = FIGURES_DIR / "fig1_global_sjfsi_equal_earth.png"
    fig.savefig(out_path, dpi=300, facecolor=BG_WHITE)
    plt.close(fig)
    return out_path


def generate_fig2_boundaries_and_flw(df24: pd.DataFrame, cs_df: pd.DataFrame) -> Path:
    """Generate 2-panel figure: 9 planetary boundary transgressions & 5-stage FLW continuum."""
    fig = plt.figure(figsize=(13.6, 6.8), dpi=300)
    add_editorial_header(
        fig,
        kicker="BIOPHYSICAL BOUNDARIES & UNIFIED LOSS-WASTE CONTINUUM  |  2024",
        title="Nine planetary boundary pressures and farm-to-fork waste across income tiers",
        subtitle="Panel A: Population-weighted transgression ratios vs. safe operating space (1.0) | Panel B: Pre-retail loss vs. retail/household waste",
        left=0.055,
        right=0.955,
        top=0.945,
        title_size=16.5,
    )

    # Panel A: 9 Planetary Boundaries by Income Group
    ax1 = fig.add_axes([0.08, 0.14, 0.41, 0.66])
    style_editorial_axes(ax1, grid_axis="x")
    tiers = [("Low", SERIES_COLORS["Gold"]), ("Low-Middle", SERIES_COLORS["Teal"]), ("Upper-Middle", SERIES_COLORS["Prussian"]), ("High", SERIES_COLORS["Claret"])]

    y_pos = np.arange(len(BOUNDARIES))
    bar_h = 0.18
    for ti, (tname, col) in enumerate(tiers):
        sub = df24[df24["income_group"] == tname]
        ratios = [float(np.average(sub[f"b_{b}_ratio"], weights=sub["pop_millions"])) for b in BOUNDARIES]
        offset = (ti - 1.5) * bar_h
        ax1.barh(y_pos + offset, ratios, height=bar_h, color=col, alpha=0.9, label=tname, edgecolor="white", linewidth=0.4)

    ax1.axvline(1.0, color=SERIES_COLORS["Obsidian"], linestyle="--", linewidth=1.2, zorder=5)
    ax1.text(1.08, 4.0, "Safe Limit\n(1.0x)", fontsize=8.0, fontweight="bold", color=INK_PRIMARY,
             bbox=dict(facecolor=BG_WHITE, edgecolor=BORDER_LIGHT, pad=0.22), zorder=6)

    b_labels = [BOUNDARY_SPECS[b]["short"] for b in BOUNDARIES]
    ax1.set_yticks(y_pos)
    ax1.set_yticklabels(b_labels, fontsize=8.8, color=INK_PRIMARY)
    ax1.invert_yaxis()
    ax1.set_xlabel("Consumption Footprint / Safe Operating Space Ratio", fontsize=9.2, fontweight="semibold")
    ax1.set_xlim(0, max(3.6, ax1.get_xlim()[1] * 1.05))
    ax1.set_title("A. Nine Planetary Boundaries by Income Tier", loc="left", fontsize=11.0, fontweight="bold", fontfamily=SERIF_FONTS, pad=10)
    style_editorial_legend(ax1, loc="lower right", title="Income Tier", title_fontsize=8.2)

    # Panel B: 5-Stage x 8-Commodity Global FLW Mass (Mt)
    ax2 = fig.add_axes([0.57, 0.14, 0.39, 0.66])
    style_editorial_axes(ax2, grid_axis="y")

    piv = cs_df.pivot_table(index="commodity", columns="stage_code", values="waste_kt", aggfunc="sum").loc[COMMODITIES] / 1000.0  # Mt
    stage_colors = {
        "S1": "#b07d2b",  # FAO Harvest
        "S2": "#c86d2d",  # FAO Storage/Transport
        "S3": "#d99252",  # FAO Processing
        "S4": "#1d4e89",  # UNEP Retail
        "S5": "#0f766e",  # UNEP Household
    }
    stage_labels = {
        "S1": "S1 Harvest (FAO)",
        "S2": "S2 Storage & Transport (FAO)",
        "S3": "S3 Processing (FAO)",
        "S4": "S4 Retail (UNEP)",
        "S5": "S5 Household (UNEP)",
    }

    x = np.arange(len(COMMODITIES))
    bottom = np.zeros(len(COMMODITIES))
    for stg in ["S1", "S2", "S3", "S4", "S5"]:
        vals = piv[stg].to_numpy()
        ax2.bar(x, vals, bottom=bottom, width=0.62, color=stage_colors[stg], label=stage_labels[stg], edgecolor="white", linewidth=0.5)
        bottom += vals

    # Annotate total Mt on top of each commodity bar
    for xi, tot in enumerate(bottom):
        ax2.text(xi, tot + 12, f"{tot:.0f}", ha="center", va="bottom", fontsize=7.8, fontweight="semibold", color=INK_PRIMARY)

    short_comm = ["Cereals", "Legumes", "Leafy\nGreens", "Fruits", "Roots &\nOils", "Dairy", "Poultry &\nFish", "Beef"]
    ax2.set_xticks(x)
    ax2.set_xticklabels(short_comm, fontsize=8.4)
    ax2.set_ylabel("Global Food Loss & Waste Mass (Million Tonnes / yr)", fontsize=9.2, fontweight="semibold")
    ax2.set_ylim(0, max(bottom) * 1.18)
    ax2.set_title("B. Unified FAO Pre-Retail & UNEP Retail/Household Continuum", loc="left", fontsize=11.0, fontweight="bold", fontfamily=SERIF_FONTS, pad=10)
    style_editorial_legend(ax2, loc="upper right", ncol=1, fontsize=8.0)

    add_editorial_footer(
        fig,
        "Source: VERITROPH 3.0 96x96 Physical MRIO & R Hierarchical Bayesian FLW Harmonizer (M = 200 posterior draws).",
    )

    out_path = FIGURES_DIR / "fig2_nine_boundaries_and_flw.png"
    fig.savefig(out_path, dpi=300, facecolor=BG_WHITE)
    plt.close(fig)
    return out_path


def generate_fig3_tca_and_nlf(df24: pd.DataFrame, cs_df: pd.DataFrame) -> Path:
    """Generate 2-panel figure: TCA shadow-price decomposition & NLF vs Affordability."""
    fig = plt.figure(figsize=(13.6, 6.8), dpi=300)
    add_editorial_header(
        fig,
        kicker="TRUE COST ACCOUNTING & NUTRITIONAL LOSS FOOTPRINTS  |  2024",
        title="Hidden social-ecological prices and micronutrient days lost per capita",
        subtitle="Panel A: Global quantity-weighted market vs. true shadow price ($/kg) | Panel B: Nutrient-Loss Footprint vs. healthy-diet affordability",
        left=0.055,
        right=0.955,
        top=0.945,
        title_size=16.5,
    )

    # Panel A: Commodity True Cost Decomposition ($/kg)
    ax1 = fig.add_axes([0.075, 0.14, 0.41, 0.66])
    style_editorial_axes(ax1, grid_axis="x")

    # Weighted average across countries by waste_kt
    comp_rows = []
    for cname in COMMODITIES:
        sub = cs_df[cs_df["commodity"] == cname]
        w = np.maximum(1e-6, sub["waste_kt"].to_numpy())
        comp_rows.append({
            "comm": cname,
            "mkt": float(np.average(sub["mkt_price_kg"], weights=w)),
            "env": float(np.average(sub["env_cost_kg"], weights=w)),
            "hlth": float(np.average(sub["health_cost_kg"], weights=w)),
            "soc": float(np.average(sub["social_cost_kg"], weights=w)),
            "true": float(np.average(sub["true_price_kg"], weights=w)),
        })
    cdf = pd.DataFrame(comp_rows)
    y = np.arange(len(COMMODITIES))

    # Plot stacked bars handling negative health benefit (legumes, greens, fruits)
    ax1.barh(y, cdf["mkt"], height=0.58, color=SERIES_COLORS["Obsidian"], label="Market Price")
    ax1.barh(y, cdf["env"], left=cdf["mkt"], height=0.58, color=SERIES_COLORS["Claret"], label="9-Boundary Env. Cost")
    left_soc = cdf["mkt"] + cdf["env"]
    ax1.barh(y, cdf["soc"], left=left_soc, height=0.58, color=SERIES_COLORS["Gold"], label="Living-Wage Gap")
    pos_hlth = np.maximum(0.0, cdf["hlth"])
    neg_hlth = np.minimum(0.0, cdf["hlth"])
    ax1.barh(y, pos_hlth, left=left_soc + cdf["soc"], height=0.58, color=SERIES_COLORS["Amber"], label="Health Burden (+DALY)")
    ax1.barh(y, neg_hlth, left=0.0, height=0.58, color=SERIES_COLORS["Teal"], label="Protective Health Credit (-DALY)")

    ax1.scatter(cdf["true"], y, color="#ffffff", edgecolor=SERIES_COLORS["Prussian"], s=52, linewidth=1.8, zorder=6, label="Net True Price ($/kg)")
    ax1.axvline(0.0, color="#94a3b8", linewidth=0.9)

    for yi, tv in enumerate(cdf["true"]):
        x_txt = max(tv, (left_soc + cdf["soc"] + pos_hlth).iloc[yi]) + 1.2
        ax1.text(x_txt, yi, f"${tv:.2f}", va="center", fontsize=8.0, fontweight="bold", color=INK_PRIMARY)

    comm_short = [COMMODITY_LABELS[c].split("&")[0].strip() for c in COMMODITIES]
    ax1.set_yticks(y)
    ax1.set_yticklabels(comm_short, fontsize=8.8, color=INK_PRIMARY)
    ax1.invert_yaxis()
    ax1.set_xlabel("USD per Kilogram (Global Waste-Weighted Mean)", fontsize=9.2, fontweight="semibold")
    ax1.set_xlim(-22, max(cdf["true"]) * 1.18)
    ax1.set_title("A. True Cost Accounting Price Wedge by Commodity", loc="left", fontsize=11.0, fontweight="bold", fontfamily=SERIF_FONTS, pad=10)
    style_editorial_legend(ax1, loc="upper right", fontsize=7.6)

    # Panel B: Macro-Regional NLF (days/cap) vs Healthy Diet Affordability (with 95% CrI)
    ax2 = fig.add_axes([0.57, 0.14, 0.39, 0.66])
    style_editorial_axes(ax2, grid_axis="both")

    macro_colors = {
        "Sub-Saharan Africa": SERIES_COLORS["Claret"],
        "South Asia": SERIES_COLORS["Amber"],
        "Middle East & North Africa": SERIES_COLORS["Gold"],
        "Latin America & Caribbean": SERIES_COLORS["Plum"],
        "East & Southeast Asia": SERIES_COLORS["Teal"],
        "Europe & Central Asia": SERIES_COLORS["Prussian"],
        "North America": SERIES_COLORS["Obsidian"],
        "Oceania": "#3b82f6",
    }

    # Plot individual countries softly + macro-region weighted centroids with 95% CrIs
    for mr, col in macro_colors.items():
        sub = df24[df24["macro_region"] == mr]
        ax2.scatter(
            sub["pillar_affordability"] * 100.0,
            sub["nlf_days_pc"],
            s=np.clip(np.sqrt(sub["pop_millions"]) * 8.0, 14, 180),
            color=col,
            alpha=0.26,
            edgecolor="white",
            linewidth=0.4,
            zorder=2,
        )
        w = sub["pop_millions"].to_numpy()
        aff_m = float(np.average(sub["pillar_affordability"] * 100.0, weights=w))
        nlf_m = float(np.average(sub["nlf_days_pc"], weights=w))
        nlf_lo = float(np.average(sub["nlf_lo95"], weights=w))
        nlf_hi = float(np.average(sub["nlf_hi95"], weights=w))
        ax2.errorbar(
            aff_m, nlf_m,
            yerr=[[nlf_m - nlf_lo], [nlf_hi - nlf_m]],
            fmt="o", color=col, mfc="#ffffff", mec=col, mew=1.8, markersize=8.5, capsize=3.5, elinewidth=1.4, zorder=5,
        )
        short_mr = mr.replace("Sub-Saharan Africa", "SSA").replace("Middle East & North Africa", "MENA").replace("Latin America & Caribbean", "LAC").replace("East & Southeast Asia", "E & SE Asia").replace("Europe & Central Asia", "Europe & CA")
        dy_map = {
            "Sub-Saharan Africa": 14,
            "South Asia": -20,
            "Middle East & North Africa": 20,
            "Latin America & Caribbean": 24,
            "Oceania": -24,
            "East & Southeast Asia": 18,
            "Europe & Central Asia": 16,
            "North America": 15,
        }
        dx_map = {
            "Middle East & North Africa": -5.2,
            "Latin America & Caribbean": 6.5,
            "Oceania": 0.0,
        }
        ax2.text(
            aff_m + dx_map.get(mr, 0.0), nlf_m + dy_map.get(mr, 14), short_mr, ha="center", va="center", fontsize=8.0, fontweight="bold", color=col,
            bbox=dict(facecolor=BG_WHITE, edgecolor="none", alpha=0.88, pad=0.14), zorder=6,
        )

    ax2.set_xlabel("Healthy Diet Affordability (% Households within 52% Income Cap)", fontsize=9.0, fontweight="semibold")
    ax2.set_ylabel("Nutrient-Loss Footprint (Adult-Eq. Days Lost / Cap / Yr)", fontsize=9.0, fontweight="semibold")
    ax2.set_xlim(-3, 105)
    ax2.set_ylim(40, max(df24["nlf_days_pc"].quantile(0.97) * 1.15, 420))
    ax2.set_title("B. Micronutrient Loss vs. Dietary Affordability (95% CrI)", loc="left", fontsize=11.0, fontweight="bold", fontfamily=SERIF_FONTS, pad=10)

    add_editorial_footer(
        fig,
        "Source: VERITROPH 3.0 TCA Engine (VSLY x DALY + 9-Boundary Shadow Prices + Living-Wage Gap) & R MCMC Posterior.",
    )

    out_path = FIGURES_DIR / "fig3_tca_shadow_prices_and_nlf.png"
    fig.savefig(out_path, dpi=300, facecolor=BG_WHITE)
    plt.close(fig)
    return out_path


def generate_fig4_spa_and_stata_policy(spa_df: pd.DataFrame, cf_df: pd.DataFrame, df24: pd.DataFrame) -> Path:
    """Generate 2-panel figure: Top Cross-Border/Tier-1 MRIO Leakage Paths & Stata Policy Counterfactuals."""
    fig = plt.figure(figsize=(13.6, 6.8), dpi=300)
    add_editorial_header(
        fig,
        kicker="BILATERAL MRIO LEAKAGE & CAUSAL POLICY SIMULATIONS  |  STATA 17 MP",
        title="Embodied supply-chain waste hotspots and subsidy redirection counterfactuals",
        subtitle="Panel A: Top cross-border & Tier-1 upstream GHG leakage chains | Panel B: Stata 17 counterfactual impacts on SJ-FSI & True Cost",
        left=0.055,
        right=0.955,
        top=0.945,
        title_size=16.5,
    )

    # Panel A: Top 10 Cross-Border or Tier-1 Upstream MRIO Structural Paths (Mt CO2e embodied in FLW)
    ax1 = fig.add_axes([0.235, 0.14, 0.28, 0.66])
    style_editorial_axes(ax1, grid_axis="x")

    hub_map = df24.set_index("iso3")["primary_hub"].to_dict()
    spa_ext = spa_df.copy()
    spa_ext["consumer_hub"] = spa_ext["consumer_iso3"].map(hub_map)
    spa_cross = spa_ext[(spa_ext["tier"] == 1) | (spa_ext["producer_hub"] != spa_ext["consumer_hub"])]
    top10 = spa_cross.head(10).copy() if len(spa_cross) >= 10 else spa_df.head(10).copy()
    y = np.arange(len(top10))
    bar_cols = [SERIES_COLORS["Prussian"] if t == 0 else SERIES_COLORS["Amber"] for t in top10["tier"]]
    ax1.barh(y, top10["embodied_ghg_mt"], height=0.60, color=bar_cols, edgecolor="white", linewidth=0.5)

    for yi, val in enumerate(top10["embodied_ghg_mt"]):
        ax1.text(val + max(top10["embodied_ghg_mt"]) * 0.02, yi, f"{val:.1f} Mt", va="center", fontsize=7.9, fontweight="semibold", color=INK_PRIMARY)

    # Clean compact path labels
    labels = []
    for _, r in top10.iterrows():
        c_lbl = str(r["consumer_iso3"])
        p_lbl = str(r["producer_hub"]).replace("_HUB", "")
        u_lbl = str(r["upstream_commodity"]).replace("poultry_fish", "poultry")
        w_lbl = str(r["wasted_commodity"]).replace("poultry_fish", "poultry")
        if int(r["tier"]) == 0:
            labels.append(f"{p_lbl} -> {c_lbl} ({w_lbl}, T0)")
        else:
            labels.append(f"{p_lbl} ({u_lbl}) -> {c_lbl} ({w_lbl}, T1)")

    ax1.set_yticks(y)
    ax1.set_yticklabels(labels, fontsize=8.0, color=INK_PRIMARY)
    ax1.invert_yaxis()
    ax1.set_xlim(0, max(top10["embodied_ghg_mt"]) * 1.24)
    ax1.set_xlabel("Embodied FLW GHG Leakage (Mt CO2e / yr)", fontsize=9.0, fontweight="semibold")
    ax1.set_title("A. Top MRIO Structural Leakage Paths", loc="left", fontsize=11.0, fontweight="bold", fontfamily=SERIF_FONTS, pad=10)

    # Custom legend for Tier 0 vs Tier 1
    from matplotlib.patches import Patch
    ax1.legend(
        handles=[
            Patch(facecolor=SERIES_COLORS["Prussian"], label="Tier 0: Direct Origin"),
            Patch(facecolor=SERIES_COLORS["Amber"], label="Tier 1: Upstream Feed/Input"),
        ],
        loc="lower right", frameon=True, facecolor=BG_WHITE, edgecolor=BORDER_LIGHT, fontsize=7.8,
    )

    # Panel B: Stata 17 Counterfactual SJ-FSI Gain (+Delta) & % True Cost Reduction
    ax2 = fig.add_axes([0.60, 0.14, 0.355, 0.66])
    style_editorial_axes(ax2, grid_axis="y")

    sc_order = ["ColdChain_20pct", "LegumeShift_15pct", "DietVouchers_10pct", "Combined_SafeJust_Pkg"]
    sc_labels = ["Cold-Chain\n+20% Shift", "Legume\n+15% Shift", "Diet Vouchers\n+10% Shift", "Combined\nSafe & Just"]
    reg_focus = [
        ("Global", SERIES_COLORS["Obsidian"], "o"),
        ("Sub-Saharan Africa", SERIES_COLORS["Claret"], "s"),
        ("South Asia", SERIES_COLORS["Amber"], "^"),
        ("Europe & Central Asia", SERIES_COLORS["Prussian"], "D"),
    ]

    x = np.arange(len(sc_order))
    offsets = [-0.21, -0.07, 0.07, 0.21]
    for idx_r, (mr_name, col, mkr) in enumerate(reg_focus):
        sub = cf_df[cf_df["macro_region"] == mr_name].set_index("scenario").loc[sc_order]
        vals = sub["delta_sjfsi"].to_numpy() * 100.0  # percentage-point scale (x100 index pts)
        yerr_lo = (sub["delta_sjfsi"] - sub["delta_sjfsi_lo95"]).to_numpy() * 100.0
        yerr_hi = (sub["delta_sjfsi_hi95"] - sub["delta_sjfsi"]).to_numpy() * 100.0
        ax2.errorbar(
            x + offsets[idx_r], vals, yerr=[yerr_lo, yerr_hi],
            fmt=mkr, color=col, mfc="#ffffff", mec=col, mew=1.6, markersize=6.8,
            capsize=3.0, elinewidth=1.3, label=mr_name.replace("Sub-Saharan Africa", "SSA").replace("Europe & Central Asia", "Europe & CA"),
            zorder=5,
        )

    # Annotate Global True Cost % reduction cleanly above the highest errorbar in each group
    glob_sub = cf_df[cf_df["macro_region"] == "Global"].set_index("scenario").loc[sc_order]
    for xi, sc in enumerate(sc_order):
        pct = float(glob_sub.loc[sc, "pct_tc_change"])
        sc_max_hi = float(cf_df[(cf_df["scenario"] == sc) & (cf_df["macro_region"].isin(["Global", "Sub-Saharan Africa", "South Asia", "Europe & Central Asia"]))]["delta_sjfsi_hi95"].max()) * 100.0
        top_y = sc_max_hi + 0.85
        ax2.text(xi, top_y, f"Global TC: {pct:.1f}%", ha="center", va="bottom", fontsize=7.5, fontweight="bold", color=SERIES_COLORS["Teal"],
                 bbox=dict(facecolor=CARD_IVORY, edgecolor=BORDER_LIGHT, pad=0.18), zorder=7)

    ax2.set_xticks(x)
    ax2.set_xticklabels(sc_labels, fontsize=8.6)
    ax2.set_ylabel("SJ-FSI Gain (+Index Points x 100, 95% CI)", fontsize=9.0, fontweight="semibold")
    ax2.set_ylim(0, max(cf_df["delta_sjfsi_hi95"]) * 100.0 * 1.18)
    ax2.set_title("B. Stata 17 Subsidy Redirection Counterfactuals", loc="left", fontsize=11.0, fontweight="bold", fontfamily=SERIF_FONTS, pad=10)
    style_editorial_legend(ax2, loc="upper left", fontsize=8.0)

    add_editorial_footer(
        fig,
        "Source: VERITROPH 3.0 96x96 MRIO Structural Path Analysis & Stata 17 MP Policy Simulator (N = 2,430 panel obs).",
    )

    out_path = FIGURES_DIR / "fig4_mrio_spa_and_stata_policy.png"
    fig.savefig(out_path, dpi=300, facecolor=BG_WHITE)
    plt.close(fig)
    return out_path


def generate_fig5_frontier3() -> Path:
    """Generate 3-panel 300-DPI Frontier 3.0 figure: QUAIDS regimes, Bioavailable B-NLF, & Shock Replay."""
    q_sum = pd.read_csv(OUTPUT_TABLES_DIR / "quaids_elasticity_welfare.csv")
    bnlf_sum = pd.read_csv(OUTPUT_TABLES_DIR / "bioavailability_gap_summary.csv")
    replay_yr = pd.read_csv(OUTPUT_TABLES_DIR / "shock_replay_validation.csv")
    snap3 = json.loads((DATA_BANK_DIR / "frontier_3_snapshot.json").read_text(encoding="utf-8"))
    sr_meta = snap3["shockReplay"]

    fig = plt.figure(figsize=(14.4, 6.8), dpi=300)
    add_editorial_header(
        fig,
        kicker="VERITROPH 3.0 FRONTIER EXTENSIONS  |  QUAIDS, BIOAVAILABILITY & VALIDATION",
        title="Endogenous fiscal substitution, micronutrient bioavailability and shock validation",
        subtitle="Panel A: QUAIDS beef-tax vs. revenue-recycled affordability & SJ-FSI | Panel B: Raw vs. Bioavailable NLF | Panel C: 2016-2024 Shock Replay",
        left=0.05,
        right=0.96,
        top=0.945,
        title_size=16.2,
    )

    # Panel A: QUAIDS Regimes across Income Tiers (Delta SJ-FSI x100 & Delta Affordability pp)
    ax1 = fig.add_axes([0.055, 0.16, 0.26, 0.63])
    style_editorial_axes(ax1, grid_axis="y")
    tiers = ["Low", "Low-Middle", "Upper-Middle", "High"]
    reg_cfg = [
        ("Uncompensated_BeefTax_35pct", "Uncomp. Beef Tax", SERIES_COLORS["Claret"]),
        ("LegumeSubsidy_Recycle", "Legume Subsidy", SERIES_COLORS["Teal"]),
        ("Pareto_SafeJust_Recycle", "Pareto Safe & Just", SERIES_COLORS["Prussian"]),
    ]
    x = np.arange(len(tiers))
    bw = 0.24
    for ri, (rkey, rlbl, col) in enumerate(reg_cfg):
        sub = q_sum[(q_sum["regime"] == rkey) & (q_sum["income_group"].isin(tiers))].set_index("income_group").loc[tiers]
        vals = sub["delta_affordability_pw"].to_numpy() * 100.0
        ax1.bar(x + (ri - 1.0) * bw, vals, width=bw, color=col, label=rlbl, edgecolor="white", linewidth=0.4)

    ax1.axhline(0.0, color="#64748b", linewidth=0.9)
    ax1.set_xticks(x)
    ax1.set_xticklabels(["Low", "Low-\nMid", "Upper-\nMid", "High"], fontsize=8.2)
    ax1.set_ylabel("Affordability Shift (Percentage Points)", fontsize=8.8, fontweight="semibold")
    ax1.set_title("A. QUAIDS Dietary Affordability Response", loc="left", fontsize=10.3, fontweight="bold", fontfamily=SERIF_FONTS, pad=9)
    style_editorial_legend(ax1, loc="upper left", fontsize=7.4)

    # Panel B: Raw NLF vs. Bioavailable B-NLF by Macro-Region
    ax2 = fig.add_axes([0.395, 0.16, 0.25, 0.63])
    style_editorial_axes(ax2, grid_axis="x")
    bnlf_sorted = bnlf_sum.sort_values("raw_nlf_pw", ascending=True).reset_index(drop=True)
    y2 = np.arange(len(bnlf_sorted))
    bh = 0.34
    ax2.barh(y2 - bh / 2, bnlf_sorted["raw_nlf_pw"], height=bh, color=SERIES_COLORS["Gold"], label="Raw NLF (days/cap)")
    ax2.barh(y2 + bh / 2, bnlf_sorted["bio_nlf_pw"], height=bh, color=SERIES_COLORS["Prussian"], label="Bioavailable B-NLF")

    short_mr = [
        m.replace("Sub-Saharan Africa", "SSA")
        .replace("Middle East & North Africa", "MENA")
        .replace("Latin America & Caribbean", "LAC")
        .replace("East & Southeast Asia", "E & SE Asia")
        .replace("Europe & Central Asia", "Europe & CA")
        for m in bnlf_sorted["macro_region"]
    ]
    ax2.set_yticks(y2)
    ax2.set_yticklabels(short_mr, fontsize=8.0)
    ax2.set_xlabel("Adult-Eq. Days Lost / Cap / Yr", fontsize=8.8, fontweight="semibold")
    ax2.set_xlim(0, max(bnlf_sorted["raw_nlf_pw"]) * 1.18)
    ax2.set_title("B. Phytate & Heme Bioavailability Gap", loc="left", fontsize=10.3, fontweight="bold", fontfamily=SERIF_FONTS, pad=9)
    style_editorial_legend(ax2, loc="lower right", fontsize=7.4)

    # Panel C: Out-of-Sample Historical Shock Replay (2017-2024)
    ax3 = fig.add_axes([0.715, 0.16, 0.245, 0.63])
    style_editorial_axes(ax3, grid_axis="both")
    yrs = replay_yr["year"].to_numpy()
    obs_i = replay_yr["obs_mean_infl_pct"].to_numpy()
    pred_i = replay_yr["pred_mean_infl_pct"].to_numpy()

    ax3.plot(yrs, obs_i, color=SERIES_COLORS["Obsidian"], linewidth=2.0, marker="o", mfc="#ffffff", mec=SERIES_COLORS["Obsidian"], mew=1.5, markersize=5.5, label="Observed WB CPI (%)")
    ax3.plot(yrs, pred_i, color=SERIES_COLORS["Claret"], linewidth=2.0, linestyle="--", marker="s", mfc="#ffffff", mec=SERIES_COLORS["Claret"], mew=1.5, markersize=5.0, label="VERITROPH Nowcast")

    ax3.axvspan(2021.7, 2023.3, color="#f9f8f4", alpha=0.85, zorder=0)
    ax3.text(2022.5, max(obs_i.max(), pred_i.max()) * 1.15, "2022-23 Shock", ha="center", va="top", fontsize=7.5, color=GOLD_ACCENT, fontweight="bold",
             bbox=dict(facecolor=BG_WHITE, edgecolor="none", pad=0.15))
    ax3.text(
        0.04, 0.94,
        f"OOS R2 = {sr_meta['r2_oos']:.3f}\nHit Rate = {sr_meta['spike_hit_rate_pct']:.1f}%\nRMSE = {sr_meta['rmse_pct']:.2f}%",
        transform=ax3.transAxes, va="top", fontsize=7.6, color=INK_PRIMARY,
        bbox=dict(boxstyle="round,pad=0.3", facecolor=CARD_IVORY, edgecolor=GOLD_RIM, lw=0.8),
    )
    ax3.set_xticks(yrs[::2])
    ax3.set_ylabel("Annual Food / CPI Inflation (%)", fontsize=8.8, fontweight="semibold")
    ax3.set_ylim(0, max(obs_i.max(), pred_i.max()) * 1.25)
    ax3.set_title("C. Historical Shock Replay (OOS)", loc="left", fontsize=10.3, fontweight="bold", fontfamily=SERIF_FONTS, pad=9)
    style_editorial_legend(ax3, loc="lower right", fontsize=7.3)

    add_editorial_footer(
        fig,
        "Source: VERITROPH 3.0 QUAIDS Engine, WHO/Miller Phytate Bioavailability Model & World Bank WDI 2017-2024 Validation.",
    )

    out_path = FIGURES_DIR / "fig5_veritroph_quaids_bnlf_validation.png"
    fig.savefig(out_path, dpi=300, facecolor=BG_WHITE)
    plt.close(fig)
    return out_path


def generate_all_figures() -> list[str]:
    apply_editorial_rcparams()
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    df24 = pd.read_parquet(DATA_BANK_DIR / "veritroph_regional_2024.parquet")
    cs_df = pd.read_parquet(DATA_BANK_DIR / "veritroph_commodity_stage.parquet")
    spa_df = pd.read_parquet(DATA_BANK_DIR / "veritroph_mrio_spa.parquet")
    cf_df = pd.read_csv(OUTPUT_TABLES_DIR / "stata_counterfactuals.csv")
    snap = json.loads((DATA_BANK_DIR / "web_databank_snapshot.json").read_text(encoding="utf-8"))

    paths = [
        generate_fig1_equal_earth(df24, snap["globalKpis"]),
        generate_fig2_boundaries_and_flw(df24, cs_df),
        generate_fig3_tca_and_nlf(df24, cs_df),
        generate_fig4_spa_and_stata_policy(spa_df, cf_df, df24),
        generate_fig5_frontier3(),
    ]
    return [str(p) for p in paths]


if __name__ == "__main__":
    outs = generate_all_figures()
    print(json.dumps(outs, indent=2))
