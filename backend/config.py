"""
Green Pledge – Central configuration
All URLs, env-vars, and constants live here so they're easy to update.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

def _clean_env(name: str, default: str = "") -> str:
    return (os.getenv(name, default) or default).strip().strip('"').strip("'")

def _resolve_path(val: str) -> str:
    p = Path(val)
    return str(p if p.is_absolute() else (BASE_DIR / p).resolve())

# ── Environment variables ──────────────────────────────────────────────────
GEMINI_API_KEY: str = _clean_env("GEMINI_API_KEY", "")
SECRET_KEY: str     = _clean_env("SECRET_KEY", "green-pledge-secret-key-change-me")
DATABASE_URL: str   = _resolve_path(_clean_env("DATABASE_URL", "./green_pledge.db"))
UPLOAD_DIR: str     = _resolve_path(_clean_env("UPLOAD_DIR", "./uploads"))

# ── Nursery / external URLs (update here if government sites change) ───────
NURSERY_URLS = {
    "forest_dept_free_saplings": "https://www.tnagrisnet.tn.gov.in/people_app/forest/index/en",
    "green_tn_mission_nursery":  "https://nursery.greentnmission.com/",
    "google_maps_nursery_search": "https://www.google.com/maps/search/?api=1&query=forest+department+nursery+near+{lat},{lng}",
    "google_maps_district_search": "https://www.google.com/maps/search/?api=1&query=forest+department+nursery+{district}+Tamil+Nadu",
    "toll_free": "1800 599 7634",
}

# ── Open-Meteo ─────────────────────────────────────────────────────────────
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

# ── Reward slab defaults (seeded once, editable via admin) ─────────────────
DEFAULT_REWARD_SLABS = [
    {"trees_needed": 25,  "rupees": 100},
    {"trees_needed": 50,  "rupees": 200},
    {"trees_needed": 500, "rupees": 1000},
]

# ── CO2 approximation note ─────────────────────────────────────────────────
CO2_DISCLAIMER_EN = (
    "CO₂ estimates are approximations based on average growth rates "
    "for each species in Tamil Nadu conditions. Actual absorption may vary."
)
CO2_DISCLAIMER_TA = (
    "CO₂ மதிப்பீடுகள் தமிழ்நாடு நிலைமைகளில் ஒவ்வொரு இனத்தின் "
    "சராசரி வளர்ச்சி விகிதங்களின் அடிப்படையில் தோராயமான கணக்கீடுகள் ஆகும்."
)

# ── Location check threshold (metres) ─────────────────────────────────────
LOCATION_CHECK_METRES = 50
