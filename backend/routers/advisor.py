"""
Green Pledge – Tree Advisor router (Gemini-powered chat)
District-wise species recommendations + free-text chat.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_db
from gemini_vision import GeminiVisionError, call_gemini_text, get_gemini_api_key

router = APIRouter(prefix="/advisor", tags=["advisor"])


@router.get("/species/{district_id}")
def species_for_district(district_id: int):
    """Return ranked species for a district, with suitability info."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT s.id, s.name_en, s.name_ta, s.co2_kg_per_year,
                   s.description_en, s.description_ta,
                   sds.priority
            FROM species_district_suitability sds
            JOIN species s ON s.id = sds.species_id
            WHERE sds.district_id = ?
            ORDER BY sds.priority ASC
            """,
            (district_id,)
        ).fetchall()
        district = conn.execute(
            "SELECT name, name_ta FROM districts WHERE id=?", (district_id,)
        ).fetchone()
    if not district:
        raise HTTPException(404, "District not found")
    return {
        "district": dict(district),
        "recommended_species": [dict(r) for r in rows],
    }


@router.get("/species")
def all_species():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM species ORDER BY name_en"
        ).fetchall()
    return [dict(r) for r in rows]


class ChatRequest(BaseModel):
    question: str
    district: str = ""
    lang: str = "en"


@router.post("/chat")
async def tree_advisor_chat(req: ChatRequest):
    if not get_gemini_api_key():
        msg = "Gemini API key not configured. Please set GEMINI_API_KEY in backend/.env."
        print(f"[Tree Advisor ERROR] {msg}", flush=True)
        raise HTTPException(503, msg)

    lang_instruction = (
        "Reply in Tamil language only." if req.lang == "ta"
        else "Reply in simple English."
    )
    district_ctx = f"The user is from {req.district} district, Tamil Nadu." if req.district else ""

    prompt = f"""You are an expert tree advisor for the Tamil Nadu government's 
'Green Pledge' programme. {district_ctx}

The user asks: "{req.question}"

Answer helpfully in 2-4 sentences. Focus on:
- Which tree species are suitable for Tamil Nadu conditions
- Local Tamil names where relevant
- Practical planting tips
- Drought tolerance, soil type, water needs
{lang_instruction}
Do not use markdown. Be friendly and encouraging."""

    try:
        answer = call_gemini_text(prompt, temperature=0.4)
        return {"answer": answer}
    except GeminiVisionError as exc:
        print(f"[Tree Advisor ERROR] {exc.message}", flush=True)
        raise HTTPException(exc.status_code, exc.message)
    except Exception as exc:
        print(f"[Tree Advisor ERROR] {exc}", flush=True)
        raise HTTPException(502, f"Tree Advisor Gemini error: {str(exc)}")
