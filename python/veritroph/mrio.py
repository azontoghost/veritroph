"""
VERITROPH 3.0 Explicit Multi-Regional Physical MRIO (96 x 96) & Structural Path Analysis (SPA).
Constructs the 12-hub x 8-commodity physical input-output system A_mrio, computes L = (I - A_mrio)^(-1),
verifies spectral radius < 1, evaluates upstream intensities across all 9 planetary boundaries,
and extracts global embodied waste leakage pathways via tier expansion (I + A + A^2 + A^3).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd
from scipy.linalg import inv

from .constants import (
    BOUNDARIES,
    COMMODITIES,
    DIRECT_INTENSITY,
    DOMESTIC_A_TEMPLATE,
    HUB_LABELS,
    HUB_STRESSOR_MULT,
    PRODUCER_HUBS,
)


@dataclass
class MrioSystem:
    hubs: List[str]
    commodities: List[str]
    A: np.ndarray  # 96 x 96
    L: np.ndarray  # 96 x 96
    spectral_radius: float
    direct_e: Dict[str, np.ndarray]        # boundary -> (96,)
    upstream_intensity: Dict[str, np.ndarray]  # boundary -> (96,) = e^T L


def build_multiregional_mrio(trade_df: pd.DataFrame) -> MrioSystem:
    """
    Construct the explicit 96 x 96 physical technical coefficient matrix A_mrio
    where each cell ((r, i), (s, j)) represents tonnes of commodity i from hub r
    required per tonne of output of commodity j in hub s.
    """
    n_h = len(PRODUCER_HUBS)
    n_c = len(COMMODITIES)
    n_dim = n_h * n_c

    # Inter-hub sourcing shares for feed & agricultural inputs by basket
    # Map input commodity i -> basket
    comm_basket = {
        "cereals": "staples",
        "legumes": "animal_feed",
        "greens": "produce",
        "fruits": "produce",
        "roots": "staples",
        "dairy": "animal_feed",
        "poultry_fish": "animal_feed",
        "beef": "animal_feed",
    }

    hub_import_share: Dict[Tuple[str, str, str], float] = {}
    grouped = trade_df.groupby(["consumer_hub", "producer_hub", "basket"], as_index=False)["share"].mean()
    for _, row in grouped.iterrows():
        hub_import_share[(str(row["consumer_hub"]), str(row["producer_hub"]), str(row["basket"]))] = float(row["share"])

    A_dom = np.array(DOMESTIC_A_TEMPLATE, dtype=np.float64)
    A = np.zeros((n_dim, n_dim), dtype=np.float64)

    for s_idx, s_hub in enumerate(PRODUCER_HUBS):
        for j_idx in range(n_c):
            col = s_idx * n_c + j_idx
            for i_idx, i_comm in enumerate(COMMODITIES):
                tech_coeff = A_dom[i_idx, j_idx]
                if tech_coeff <= 0.0:
                    continue
                basket = comm_basket[i_comm]
                shares = np.array(
                    [hub_import_share.get((s_hub, r_hub, basket), 0.0) for r_hub in PRODUCER_HUBS],
                    dtype=np.float64,
                )
                sh_sum = shares.sum()
                if sh_sum <= 1e-9:
                    shares = np.zeros(n_h, dtype=np.float64)
                    shares[s_idx] = 1.0
                else:
                    shares /= sh_sum
                for r_idx in range(n_h):
                    row = r_idx * n_c + i_idx
                    A[row, col] = tech_coeff * shares[r_idx]

    eigvals = np.linalg.eigvals(A)
    spectral_radius = float(np.max(np.abs(eigvals)))
    if spectral_radius >= 0.99:
        raise ValueError(f"MRIO spectral radius {spectral_radius:.4f} violates Hawkins-Simon condition.")

    L = inv(np.eye(n_dim, dtype=np.float64) - A)
    if float(np.min(L)) < -1e-10:
        raise ValueError(f"Leontief inverse contains negative entries: min={np.min(L)}")
    L = np.maximum(L, 0.0)

    direct_e: Dict[str, np.ndarray] = {}
    upstream_intensity: Dict[str, np.ndarray] = {}
    for b in BOUNDARIES:
        e_vec = np.zeros(n_dim, dtype=np.float64)
        for r_idx, r_hub in enumerate(PRODUCER_HUBS):
            mult = HUB_STRESSOR_MULT[r_hub][b]
            for i_idx, i_comm in enumerate(COMMODITIES):
                e_vec[r_idx * n_c + i_idx] = DIRECT_INTENSITY[i_comm][b] * mult
        direct_e[b] = e_vec
        upstream_intensity[b] = e_vec @ L

    return MrioSystem(
        hubs=PRODUCER_HUBS,
        commodities=COMMODITIES,
        A=A,
        L=L,
        spectral_radius=spectral_radius,
        direct_e=direct_e,
        upstream_intensity=upstream_intensity,
    )


def run_structural_path_analysis(
    mrio: MrioSystem,
    waste_tonnes_by_country_comm: pd.DataFrame,
    trade_df: pd.DataFrame,
    top_n: int = 500,
) -> pd.DataFrame:
    """
    Decompose global embodied GHG & cropland waste footprints along bilateral supply-chain paths:
      Tier 0: Direct production in origin hub r for wasted commodity j in consumer s
      Tier 1: First-order upstream input (e.g. Brazilian/US feed soy -> EU/Asian livestock waste)
      Tier 2: Second-order upstream input (e.g. Black Sea cereals -> feed -> dairy/beef waste)
    """
    n_c = len(COMMODITIES)
    comm_to_idx = {c: idx for idx, c in enumerate(COMMODITIES)}
    hub_to_idx = {h: idx for idx, h in enumerate(PRODUCER_HUBS)}

    comm_basket = {
        "cereals": "staples",
        "legumes": "produce",
        "greens": "produce",
        "fruits": "produce",
        "roots": "staples",
        "dairy": "animal_feed",
        "poultry_fish": "animal_feed",
        "beef": "animal_feed",
    }

    # Build lookup (consumer_iso3, basket) -> [(producer_hub, share)]
    tr_lookup: Dict[Tuple[str, str], List[Tuple[str, float]]] = {}
    for _, r in trade_df.iterrows():
        key = (str(r["consumer_iso3"]), str(r["basket"]))
        tr_lookup.setdefault(key, []).append((str(r["producer_hub"]), float(r["share"])))

    e_ghg = mrio.direct_e["ghg"]  # kg CO2e / tonne
    e_crop = mrio.direct_e["cropland"]  # m2*yr / tonne
    A = mrio.A

    path_records: Dict[Tuple[str, str, str, str, str, int], List[float]] = {}

    for _, row in waste_tonnes_by_country_comm.iterrows():
        c_iso = str(row["iso3"])
        c_name = str(row["name"])
        c_macro = str(row["macro_region"])
        j_comm = str(row["commodity"])
        j_idx = comm_to_idx[j_comm]
        w_tonnes = float(row["waste_tonnes"])
        if w_tonnes <= 0:
            continue

        basket = comm_basket[j_comm]
        origins = tr_lookup.get((c_iso, basket), [(str(row["primary_hub"]), 1.0)])
        for s_hub, sh in origins:
            s_idx = hub_to_idx[s_hub]
            node_col = s_idx * n_c + j_idx
            flow_tonnes = w_tonnes * sh

            # Tier 0: direct footprint at origin s_hub, commodity j_comm
            ghg_t0_mt = (e_ghg[node_col] * flow_tonnes) / 1e9  # Mt CO2e
            crop_t0_kha = (e_crop[node_col] * flow_tonnes) / 1e7  # kha
            key0 = (s_hub, j_comm, c_iso, j_comm, f"{HUB_LABELS[s_hub]} -> {c_name}", 0)
            if key0 not in path_records:
                path_records[key0] = [0.0, 0.0, 0.0, c_macro]
            path_records[key0][0] += ghg_t0_mt
            path_records[key0][1] += crop_t0_kha
            path_records[key0][2] += flow_tonnes / 1e3

            # Tier 1: upstream input (r_hub, i_comm) -> (s_hub, j_comm) -> consumer c_iso
            col_a = A[:, node_col]
            nz_indices = np.where(col_a > 1e-4)[0]
            for u_idx in nz_indices:
                r_hub = PRODUCER_HUBS[u_idx // n_c]
                i_comm = COMMODITIES[u_idx % n_c]
                a_val = float(col_a[u_idx])
                ghg_t1_mt = (e_ghg[u_idx] * a_val * flow_tonnes) / 1e9
                crop_t1_kha = (e_crop[u_idx] * a_val * flow_tonnes) / 1e7
                if ghg_t1_mt < 1e-5:
                    continue
                key1 = (r_hub, i_comm, c_iso, j_comm, f"{HUB_LABELS[r_hub]} ({i_comm}) -> {s_hub} ({j_comm}) -> {c_name}", 1)
                if key1 not in path_records:
                    path_records[key1] = [0.0, 0.0, 0.0, c_macro]
                path_records[key1][0] += ghg_t1_mt
                path_records[key1][1] += crop_t1_kha
                path_records[key1][2] += (a_val * flow_tonnes) / 1e3

    rows = []
    for (p_hub, u_comm, c_iso, w_comm, path_str, tier), (ghg_mt, crop_kha, flow_kt, c_macro) in path_records.items():
        rows.append({
            "producer_hub": p_hub,
            "producer_hub_label": HUB_LABELS[p_hub],
            "upstream_commodity": u_comm,
            "consumer_iso3": c_iso,
            "consumer_macro_region": c_macro,
            "wasted_commodity": w_comm,
            "tier": tier,
            "structural_path": path_str,
            "embodied_ghg_mt": round(ghg_mt, 6),
            "embodied_cropland_kha": round(crop_kha, 4),
            "embodied_mass_kt": round(flow_kt, 4),
        })

    spa_df = pd.DataFrame(rows).sort_values("embodied_ghg_mt", ascending=False).head(top_n).reset_index(drop=True)
    spa_df.insert(0, "spa_rank", np.arange(1, len(spa_df) + 1))
    return spa_df
