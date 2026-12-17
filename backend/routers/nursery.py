"""
Green Pledge – Nursery Finder router
Returns configured external URLs; no scraping or gov system calls.
"""

from fastapi import APIRouter
from pydantic import BaseModel
from config import NURSERY_URLS

router = APIRouter(prefix="/nursery", tags=["nursery"])


class NurseryLinksRequest(BaseModel):
    lat: float | None = None
    lng: float | None = None
    district: str = ""


@router.post("/links")
def get_nursery_links(req: NurseryLinksRequest):
    """Return clickable links for the nursery finder screen."""
    if req.lat and req.lng:
        maps_url = NURSERY_URLS["google_maps_nursery_search"].format(
            lat=req.lat, lng=req.lng
        )
    elif req.district:
        maps_url = NURSERY_URLS["google_maps_district_search"].format(
            district=req.district
        )
    else:
        maps_url = "https://www.google.com/maps/search/?api=1&query=forest+department+nursery+Tamil+Nadu"

    return {
        "forest_dept": {
            "url":        NURSERY_URLS["forest_dept_free_saplings"],
            "label_en":   "Get free saplings from Forest Department",
            "label_ta":   "வனத்துறையிடம் இருந்து இலவச மரக்கன்றுகள் பெறுங்கள்",
            "note_en":    "Register with your mobile number and request seedlings",
            "note_ta":    "உங்கள் மொபைல் எண்ணை பதிவு செய்து மரக்கன்றுகளை கோருங்கள்",
        },
        "green_tn": {
            "url":        NURSERY_URLS["green_tn_mission_nursery"],
            "label_en":   "Browse government nurseries",
            "label_ta":   "அரசு நர்சரிகளை உலாவுங்கள்",
        },
        "maps": {
            "url":        maps_url,
            "label_en":   "Find nurseries near me on the map",
            "label_ta":   "வரைபடத்தில் என் அருகில் உள்ள நர்சரிகளை கண்டறியுங்கள்",
        },
        "toll_free": NURSERY_URLS["toll_free"],
        "tip_en": (
            "Tip: Get your sapling first from a government nursery, "
            "then come back here to start your 30-day planting journey!"
        ),
        "tip_ta": (
            "குறிப்பு: முதலில் அரசு நர்சரியில் இருந்து மரக்கன்று பெற்றுக்கொண்டு, "
            "பின்னர் இங்கே வந்து உங்கள் 30 நாள் மரம் நடும் பயணத்தை தொடங்குங்கள்!"
        ),
    }


@router.get("/config")
def nursery_config():
    """Return all nursery URLs for frontend config."""
    return NURSERY_URLS
