"""Canonical constants, 243-territory registry, 9-boundary EAT-Lancet 2.0 budgets, and 12-hub MRIO definitions."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Dict, List, Tuple

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_RAW_DIR = ROOT_DIR / "data" / "raw"
DATA_BANK_DIR = ROOT_DIR / "data" / "databank"
FIGURES_DIR = ROOT_DIR / "figures"
OUTPUT_TABLES_DIR = ROOT_DIR / "output" / "tables"
OUTPUT_PARITY_DIR = ROOT_DIR / "output" / "parity"

YEARS: List[int] = list(range(2015, 2025))
LATEST_YEAR: int = 2024
FORECAST_YEARS: List[int] = list(range(2025, 2036))

STAGES: List[Dict[str, object]] = [
    {"index": 0, "code": "S1", "label": "Harvest & Farm Handling", "silo": "FAO Pre-Retail Loss"},
    {"index": 1, "code": "S2", "label": "Storage & Cold-Chain Transport", "silo": "FAO Pre-Retail Loss"},
    {"index": 2, "code": "S3", "label": "Processing & Packaging", "silo": "FAO Pre-Retail Loss"},
    {"index": 3, "code": "S4", "label": "Wholesale & Retail", "silo": "UNEP Retail & Household Waste"},
    {"index": 4, "code": "S5", "label": "Household & Foodservice", "silo": "UNEP Retail & Household Waste"},
]

COMMODITIES: List[str] = [
    "cereals",
    "legumes",
    "greens",
    "fruits",
    "roots",
    "dairy",
    "poultry_fish",
    "beef",
]

COMMODITY_LABELS: Dict[str, str] = {
    "cereals": "Cereals & Maize",
    "legumes": "Legumes & Pulses",
    "greens": "Leafy Greens & Vegetables",
    "fruits": "Fruits & Orchard Crops",
    "roots": "Roots, Tubers & Oilseeds",
    "dairy": "Dairy & Milk Products",
    "poultry_fish": "Poultry & Aquaculture Fish",
    "beef": "Beef & Ruminant Meat",
}

NUTRIENTS: List[str] = ["calories", "protein", "iron", "zinc", "vitA", "folate"]

NUTRIENT_RDA: Dict[str, float] = {
    "calories": 2300.0,
    "protein": 56.0,
    "iron": 14.0,
    "zinc": 11.0,
    "vitA": 800.0,
    "folate": 400.0,
}

EDIBLE_FRACTION: Dict[str, float] = {
    "cereals": 0.88,
    "legumes": 0.96,
    "greens": 0.81,
    "fruits": 0.78,
    "roots": 0.82,
    "dairy": 0.98,
    "poultry_fish": 0.72,
    "beef": 0.68,
}

# Nutrient content per tonne of edible mass (kcal, g, mg, mg, ug RAE, ug)
NUTRIENTS_PER_TONNE: Dict[str, Dict[str, float]] = {
    "cereals": {"calories": 3_420_000, "protein": 94_000, "iron": 27_000, "zinc": 22_000, "vitA": 110_000, "folate": 380_000},
    "legumes": {"calories": 3_350_000, "protein": 224_000, "iron": 62_000, "zinc": 34_000, "vitA": 45_000, "folate": 4_250_000},
    "greens": {"calories": 270_000, "protein": 24_000, "iron": 19_000, "zinc": 4_500, "vitA": 3_650_000, "folate": 1_450_000},
    "fruits": {"calories": 560_000, "protein": 8_500, "iron": 4_200, "zinc": 2_200, "vitA": 1_240_000, "folate": 310_000},
    "roots": {"calories": 1_650_000, "protein": 28_000, "iron": 11_000, "zinc": 7_500, "vitA": 820_000, "folate": 290_000},
    "dairy": {"calories": 660_000, "protein": 35_000, "iron": 1_100, "zinc": 4_800, "vitA": 460_000, "folate": 65_000},
    "poultry_fish": {"calories": 1_780_000, "protein": 215_000, "iron": 12_500, "zinc": 16_000, "vitA": 240_000, "folate": 95_000},
    "beef": {"calories": 2_510_000, "protein": 258_000, "iron": 28_000, "zinc": 48_000, "vitA": 60_000, "folate": 82_000},
}

# Full 9 Planetary Boundaries (EAT-Lancet 2.0 Safe & Just Food System Budgets)
BOUNDARIES: List[str] = [
    "ghg",
    "cropland",
    "blueWater",
    "npRunoff",
    "biodiversity",
    "novelEntities",
    "oceanAcidification",
    "aerosolLoading",
    "ozoneDepletion",
]

BOUNDARY_SPECS: Dict[str, Dict[str, object]] = {
    "ghg": {"label": "Climate Change (GHG)", "short": "Climate (GHG)", "unit": "kg CO2e", "safe_pc": 620.0, "gamma": 1.35, "shadow_price": 0.185},
    "cropland": {"label": "Land-System Change", "short": "Cropland", "unit": "m2*yr", "safe_pc": 1625.0, "gamma": 1.05, "shadow_price": 0.090},
    "blueWater": {"label": "Freshwater Use", "short": "Blue Water", "unit": "m3", "safe_pc": 312.0, "gamma": 1.15, "shadow_price": 0.340},
    "npRunoff": {"label": "Biogeochemical N/P Flows", "short": "N/P Runoff", "unit": "kg N-eq", "safe_pc": 11.2, "gamma": 1.25, "shadow_price": 12.50},
    "biodiversity": {"label": "Biosphere Integrity Loss", "short": "Biodiversity", "unit": "E/MSY-eq", "safe_pc": 1.0, "gamma": 1.20, "shadow_price": 48.00},
    "novelEntities": {"label": "Novel Entities (Pesticides & Plastics)", "short": "Novel Entities", "unit": "g AI-eq", "safe_pc": 420.0, "gamma": 1.10, "shadow_price": 0.045},
    "oceanAcidification": {"label": "Ocean Acidification", "short": "Ocean Acid.", "unit": "kg CaCO3-eq", "safe_pc": 185.0, "gamma": 1.00, "shadow_price": 0.055},
    "aerosolLoading": {"label": "Atmospheric Aerosol Loading", "short": "Aerosols", "unit": "g PM2.5-eq", "safe_pc": 1250.0, "gamma": 0.95, "shadow_price": 0.032},
    "ozoneDepletion": {"label": "Stratospheric Ozone (N2O)", "short": "Ozone (N2O)", "unit": "g CFC11-eq", "safe_pc": 14.0, "gamma": 1.05, "shadow_price": 1.85},
}

# Direct boundary intensity per tonne of commodity output
DIRECT_INTENSITY: Dict[str, Dict[str, float]] = {
    "cereals": {"ghg": 1240.0, "cropland": 3100.0, "blueWater": 460.0, "npRunoff": 18.5, "biodiversity": 0.42, "novelEntities": 620.0, "oceanAcidification": 310.0, "aerosolLoading": 1480.0, "ozoneDepletion": 21.0},
    "legumes": {"ghg": 890.0, "cropland": 4200.0, "blueWater": 310.0, "npRunoff": 5.2, "biodiversity": 0.35, "novelEntities": 390.0, "oceanAcidification": 220.0, "aerosolLoading": 920.0, "ozoneDepletion": 9.5},
    "greens": {"ghg": 510.0, "cropland": 380.0, "blueWater": 195.0, "npRunoff": 11.4, "biodiversity": 0.18, "novelEntities": 940.0, "oceanAcidification": 135.0, "aerosolLoading": 640.0, "ozoneDepletion": 13.0},
    "fruits": {"ghg": 680.0, "cropland": 920.0, "blueWater": 390.0, "npRunoff": 9.6, "biodiversity": 0.31, "novelEntities": 860.0, "oceanAcidification": 175.0, "aerosolLoading": 780.0, "ozoneDepletion": 11.2},
    "roots": {"ghg": 980.0, "cropland": 1750.0, "blueWater": 240.0, "npRunoff": 14.2, "biodiversity": 0.56, "novelEntities": 510.0, "oceanAcidification": 245.0, "aerosolLoading": 1120.0, "ozoneDepletion": 16.4},
    "dairy": {"ghg": 3150.0, "cropland": 2400.0, "blueWater": 620.0, "npRunoff": 34.0, "biodiversity": 0.94, "novelEntities": 430.0, "oceanAcidification": 760.0, "aerosolLoading": 3450.0, "ozoneDepletion": 42.0},
    "poultry_fish": {"ghg": 5800.0, "cropland": 3400.0, "blueWater": 780.0, "npRunoff": 52.0, "biodiversity": 1.15, "novelEntities": 780.0, "oceanAcidification": 1420.0, "aerosolLoading": 4850.0, "ozoneDepletion": 58.0},
    "beef": {"ghg": 36500.0, "cropland": 14800.0, "blueWater": 1580.0, "npRunoff": 168.0, "biodiversity": 4.85, "novelEntities": 690.0, "oceanAcidification": 8900.0, "aerosolLoading": 14200.0, "ozoneDepletion": 145.0},
}

BASE_MARKET_PRICE_KG: Dict[str, float] = {
    "cereals": 1.15, "legumes": 2.20, "greens": 1.85, "fruits": 2.35,
    "roots": 1.35, "dairy": 1.90, "poultry_fish": 4.90, "beef": 11.40,
}

DALY_PER_KG: Dict[str, float] = {
    "cereals": 0.000018, "legumes": -0.00028, "greens": -0.00031, "fruits": -0.00024,
    "roots": 0.000040, "dairy": 0.000060, "poultry_fish": 0.000030, "beef": 0.000950,
}

BASE_WAGE_GAP_KG: Dict[str, float] = {
    "cereals": 0.14, "legumes": 0.22, "greens": 0.36, "fruits": 0.41,
    "roots": 0.25, "dairy": 0.28, "poultry_fish": 0.58, "beef": 1.45,
}

# Physical domestic technical coefficient template (8x8 commodities)
DOMESTIC_A_TEMPLATE: List[List[float]] = [
    [0.06, 0.01, 0.01, 0.01, 0.02, 0.24, 0.58, 0.64],
    [0.01, 0.05, 0.00, 0.00, 0.01, 0.07, 0.22, 0.18],
    [0.00, 0.00, 0.02, 0.00, 0.00, 0.02, 0.01, 0.02],
    [0.00, 0.00, 0.00, 0.02, 0.00, 0.01, 0.00, 0.01],
    [0.01, 0.01, 0.01, 0.01, 0.07, 0.09, 0.14, 0.19],
    [0.00, 0.00, 0.00, 0.00, 0.00, 0.04, 0.01, 0.03],
    [0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.05, 0.01],
    [0.00, 0.00, 0.00, 0.00, 0.00, 0.02, 0.00, 0.04],
]

# 12 Agro-Industrial Producing Hubs for Explicit 96x96 Multi-Regional MRIO
PRODUCER_HUBS: List[str] = [
    "USA", "BRA", "EU27", "IND", "CHN", "UKR_BLK",
    "SSA_HUB", "MENA_HUB", "SEA_HUB", "LAC_OTH", "ANZ", "ROW",
]

HUB_LABELS: Dict[str, str] = {
    "USA": "North America Grain Belt",
    "BRA": "Brazil Cerrado & Amazon",
    "EU27": "European Union & UK",
    "IND": "South Asia Basin",
    "CHN": "East Asia Agricultural Belt",
    "UKR_BLK": "Black Sea Grain Corridor",
    "SSA_HUB": "Sub-Saharan Africa",
    "MENA_HUB": "MENA Arid & Nile Basins",
    "SEA_HUB": "Southeast Asia Delta",
    "LAC_OTH": "Andean & Southern Cone",
    "ANZ": "Oceania Exporters",
    "ROW": "Rest of World",
}

# Hub-specific biophysical stressor multipliers [ghg, cropland, water, np, bio, novel, ocean, aerosol, ozone]
HUB_STRESSOR_MULT: Dict[str, Dict[str, float]] = {
    "USA": {"ghg": 0.94, "cropland": 0.88, "blueWater": 1.28, "npRunoff": 1.15, "biodiversity": 0.86, "novelEntities": 1.22, "oceanAcidification": 0.94, "aerosolLoading": 0.92, "ozoneDepletion": 1.12},
    "BRA": {"ghg": 1.42, "cropland": 1.38, "blueWater": 0.84, "npRunoff": 1.08, "biodiversity": 1.88, "novelEntities": 1.32, "oceanAcidification": 1.42, "aerosolLoading": 1.35, "ozoneDepletion": 1.18},
    "EU27": {"ghg": 0.86, "cropland": 0.82, "blueWater": 0.90, "npRunoff": 1.12, "biodiversity": 0.78, "novelEntities": 0.88, "oceanAcidification": 0.86, "aerosolLoading": 0.84, "ozoneDepletion": 0.95},
    "IND": {"ghg": 1.08, "cropland": 1.12, "blueWater": 2.25, "npRunoff": 1.34, "biodiversity": 1.05, "novelEntities": 1.18, "oceanAcidification": 1.08, "aerosolLoading": 1.42, "ozoneDepletion": 1.26},
    "CHN": {"ghg": 1.06, "cropland": 0.96, "blueWater": 1.44, "npRunoff": 1.52, "biodiversity": 0.98, "novelEntities": 1.48, "oceanAcidification": 1.06, "aerosolLoading": 1.45, "ozoneDepletion": 1.32},
    "UKR_BLK": {"ghg": 0.96, "cropland": 1.08, "blueWater": 1.02, "npRunoff": 0.96, "biodiversity": 0.84, "novelEntities": 0.92, "oceanAcidification": 0.96, "aerosolLoading": 0.98, "ozoneDepletion": 1.02},
    "SSA_HUB": {"ghg": 1.18, "cropland": 1.46, "blueWater": 0.98, "npRunoff": 0.68, "biodiversity": 1.34, "novelEntities": 0.64, "oceanAcidification": 1.18, "aerosolLoading": 1.14, "ozoneDepletion": 0.88},
    "MENA_HUB": {"ghg": 1.04, "cropland": 1.18, "blueWater": 2.75, "npRunoff": 1.10, "biodiversity": 0.92, "novelEntities": 1.05, "oceanAcidification": 1.04, "aerosolLoading": 1.16, "ozoneDepletion": 1.06},
    "SEA_HUB": {"ghg": 1.16, "cropland": 1.14, "blueWater": 1.16, "npRunoff": 1.24, "biodiversity": 1.42, "novelEntities": 1.26, "oceanAcidification": 1.16, "aerosolLoading": 1.22, "ozoneDepletion": 1.18},
    "LAC_OTH": {"ghg": 1.22, "cropland": 1.24, "blueWater": 0.96, "npRunoff": 1.04, "biodiversity": 1.48, "novelEntities": 1.14, "oceanAcidification": 1.22, "aerosolLoading": 1.10, "ozoneDepletion": 1.10},
    "ANZ": {"ghg": 0.92, "cropland": 1.16, "blueWater": 1.32, "npRunoff": 0.86, "biodiversity": 1.02, "novelEntities": 0.84, "oceanAcidification": 0.92, "aerosolLoading": 0.88, "ozoneDepletion": 0.94},
    "ROW": {"ghg": 1.08, "cropland": 1.10, "blueWater": 1.20, "npRunoff": 1.08, "biodiversity": 1.15, "novelEntities": 1.04, "oceanAcidification": 1.08, "aerosolLoading": 1.06, "ozoneDepletion": 1.05},
}

MACRO_MAP = {
    "SSA": "Sub-Saharan Africa",
    "MENA": "Middle East & North Africa",
    "SA": "South Asia",
    "EAP": "East & Southeast Asia",
    "ECA": "Europe & Central Asia",
    "LAC": "Latin America & Caribbean",
    "NA": "North America",
    "OC": "Oceania",
}

INC_MAP = {
    "L": "Low",
    "LM": "Low-Middle",
    "UM": "Upper-Middle",
    "H": "High",
}

AEZ_MAP = {
    "TH": "Tropical Humid",
    "TS": "Tropical Sub-Humid",
    "SA": "Semi-Arid / Steppe",
    "AR": "Arid / Desert",
    "ST": "Subtropical Monsoon",
    "TC": "Temperate Continental",
    "TM": "Temperate Maritime",
    "BO": "Boreal / Sub-Arctic",
    "MO": "Montane / Highland",
}

BASE_COMMODITY_STAGE_LOSS: Dict[str, Tuple[float, float, float, float, float]] = {
    "cereals": (0.045, 0.055, 0.032, 0.032, 0.055),
    "legumes": (0.042, 0.052, 0.028, 0.025, 0.045),
    "greens": (0.095, 0.115, 0.045, 0.088, 0.115),
    "fruits": (0.085, 0.105, 0.042, 0.082, 0.108),
    "roots": (0.082, 0.098, 0.045, 0.062, 0.082),
    "dairy": (0.048, 0.068, 0.035, 0.055, 0.088),
    "poultry_fish": (0.052, 0.072, 0.042, 0.058, 0.085),
    "beef": (0.038, 0.048, 0.042, 0.052, 0.078),
}

MACRO_DIET_BASE: Dict[str, Dict[str, float]] = {
    "Sub-Saharan Africa": {"cereals": 138, "legumes": 22, "greens": 48, "fruits": 54, "roots": 152, "dairy": 34, "poultry_fish": 16, "beef": 8},
    "Middle East & North Africa": {"cereals": 185, "legumes": 14, "greens": 86, "fruits": 94, "roots": 38, "dairy": 88, "poultry_fish": 34, "beef": 14},
    "South Asia": {"cereals": 158, "legumes": 19, "greens": 68, "fruits": 62, "roots": 32, "dairy": 92, "poultry_fish": 14, "beef": 4},
    "East & Southeast Asia": {"cereals": 152, "legumes": 14, "greens": 118, "fruits": 78, "roots": 44, "dairy": 36, "poultry_fish": 54, "beef": 10},
    "Europe & Central Asia": {"cereals": 116, "legumes": 8, "greens": 94, "fruits": 88, "roots": 68, "dairy": 215, "poultry_fish": 42, "beef": 20},
    "Latin America & Caribbean": {"cereals": 122, "legumes": 18, "greens": 64, "fruits": 96, "roots": 56, "dairy": 132, "poultry_fish": 46, "beef": 26},
    "North America": {"cereals": 106, "legumes": 8, "greens": 96, "fruits": 88, "roots": 58, "dairy": 238, "poultry_fish": 62, "beef": 34},
    "Oceania": {"cereals": 104, "legumes": 9, "greens": 84, "fruits": 86, "roots": 88, "dairy": 165, "poultry_fish": 56, "beef": 24},
}


def load_world_registry() -> List[Dict[str, object]]:
    """Parse all 243 canonical territories from src/engine/worldRegistry.ts."""
    wr_path = ROOT_DIR / "src" / "engine" / "worldRegistry.ts"
    text = wr_path.read_text(encoding="utf-8")
    pattern = re.compile(
        r"\['([A-Z]{3})',\s*(?:\"([^\"]+)\"|'([^']+)'),\s*'(\d{3})',\s*'([A-Z]+)',\s*'([A-Z]+)',\s*'([A-Z]+)',\s*([0-9.]+),\s*([0-9.]+),\s*([0-9.]+)\]"
    )
    rows: List[Dict[str, object]] = []
    for m in pattern.finditer(text):
        code, name_dq, name_sq, m49, macro, inc, aez, pop_m, gdp_ppp, gini = m.groups()
        name = name_dq if name_dq else name_sq
        rows.append(
            {
                "iso3": code,
                "name": name,
                "m49": str(int(m49)),
                "m49_padded": m49,
                "macro_region": MACRO_MAP[macro],
                "income_group": INC_MAP[inc],
                "aez_zone": AEZ_MAP[aez],
                "pop_millions": float(pop_m),
                "gdp_ppp_pc": float(gdp_ppp),
                "gini": float(gini),
            }
        )
    rows.sort(key=lambda r: str(r["iso3"]))
    return rows


def map_country_to_hub(iso3: str, macro_region: str) -> str:
    """Assign each territory to its primary agricultural trade/production hub."""
    if iso3 in ("USA", "CAN", "BMU", "SPM"):
        return "USA"
    if iso3 == "BRA":
        return "BRA"
    if iso3 == "IND":
        return "IND"
    if iso3 in ("CHN", "HKG", "MAC", "TWN"):
        return "CHN"
    if iso3 in ("UKR", "RUS", "KAZ", "BLR", "MDA", "GEO"):
        return "UKR_BLK"
    if iso3 in ("AUS", "NZL", "FJI", "PNG", "NCL", "WSM", "TON", "VUT", "SLB"):
        return "ANZ"
    if macro_region == "Europe & Central Asia":
        return "EU27"
    if macro_region == "Sub-Saharan Africa":
        return "SSA_HUB"
    if macro_region == "Middle East & North Africa":
        return "MENA_HUB"
    if macro_region == "East & Southeast Asia":
        return "SEA_HUB"
    if macro_region == "Latin America & Caribbean":
        return "LAC_OTH"
    return "ROW"
