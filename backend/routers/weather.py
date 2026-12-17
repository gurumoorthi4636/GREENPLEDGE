"""
Green Pledge – Weather + Gemini watering advice router
Fetches Open-Meteo weather for a GPS location, sends to Gemini
for a contextual watering recommendation.
"""

from datetime import datetime, timezone
import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from config import OPEN_METEO_URL
from database import get_db
from gemini_vision import GeminiVisionError, call_gemini_text, get_gemini_api_key

router = APIRouter(prefix="/weather", tags=["weather"])


async def fetch_weather(lat: float, lng: float, forecast_days: int = 3) -> dict:
    """Fetch forecast from Open-Meteo (free, no key) with retry."""
    params = {
        "latitude":    lat,
        "longitude":   lng,
        "daily":       "precipitation_sum,temperature_2m_max,temperature_2m_min,weathercode",
        "current_weather": "true",
        "timezone":    "Asia/Kolkata",
        "forecast_days": forecast_days,
    }
    last_err = None
    async with httpx.AsyncClient(timeout=20.0) as client:
        for _ in range(2):
            try:
                resp = await client.get(OPEN_METEO_URL, params=params)
                resp.raise_for_status()
                return resp.json()
            except (httpx.TimeoutException, httpx.RequestError) as exc:
                last_err = exc
    raise last_err


def weather_summary(data: dict) -> str:
    """Convert Open-Meteo response to a human-readable summary."""
    curr = data.get("current_weather", {})
    daily = data.get("daily", {})
    today_rain   = (daily.get("precipitation_sum") or [0])[0]
    tomorrow_rain = (daily.get("precipitation_sum") or [0, 0])[1] if len((daily.get("precipitation_sum") or [])) > 1 else 0
    temp_max     = (daily.get("temperature_2m_max") or [0])[0]

    lines = [
        f"Current temperature: {curr.get('temperature', '?')}°C",
        f"Today's rainfall: {today_rain} mm",
        f"Tomorrow's rainfall: {tomorrow_rain} mm",
        f"Max temperature today: {temp_max}°C",
    ]
    return ". ".join(lines)


async def gemini_watering_advice(
    weather_text: str, species_en: str, species_ta: str, lang: str
) -> str:
    if not get_gemini_api_key():
        msg = "Gemini API key not configured. Please set GEMINI_API_KEY in backend/.env."
        print(f"[Watering Advice Gemini ERROR] {msg}", flush=True)
        raise HTTPException(503, msg)

    lang_instruction = (
        "Reply in Tamil language only." if lang == "ta"
        else "Reply in simple English."
    )

    prompt = f"""You are a helpful assistant for a government tree planting programme in Tamil Nadu, India.
A user has planted a {species_en} ({species_ta}) tree.
Here is the current weather at the planting site:
{weather_text}

Give a SHORT (1-2 sentence) watering recommendation. {lang_instruction}
Focus: should they water today or not? Be specific and friendly.
Do not use markdown formatting."""

    try:
        return call_gemini_text(prompt, temperature=0.3)
    except GeminiVisionError as exc:
        print(f"[Watering Advice Gemini ERROR] {exc.message}", flush=True)
        raise HTTPException(exc.status_code, exc.message)
    except Exception as e:
        print(f"[Watering Advice Gemini ERROR] {e}", flush=True)
        raise HTTPException(502, f"Gemini watering advice error: {str(e)}")


class WeatherRequest(BaseModel):
    lat: float
    lng: float
    species_en: str
    species_ta: str
    lang: str = "en"


@router.post("/advice")
async def watering_advice(req: WeatherRequest):
    try:
        weather_data = await fetch_weather(req.lat, req.lng)
    except Exception as e:
        detail = str(e).strip() or repr(e)
        msg = f"Open-Meteo weather fetch failed ({type(e).__name__}): {detail}"
        print(f"[Open-Meteo ERROR] {msg}", flush=True)
        raise HTTPException(503, msg)

    summary = weather_summary(weather_data)
    advice  = await gemini_watering_advice(
        summary, req.species_en, req.species_ta, req.lang
    )

    daily = weather_data.get("daily", {})
    return {
        "advice":        advice,
        "weather_summary": summary,
        "forecast": {
            "dates":      daily.get("time", []),
            "rain_mm":    daily.get("precipitation_sum", []),
            "temp_max":   daily.get("temperature_2m_max", []),
            "temp_min":   daily.get("temperature_2m_min", []),
        },
    }


def _generate_health_alert_message(
    district_name: str, total_rain: float, peak_temp: float, lang: str
) -> tuple[str, str]:
    fallback_en = (
        f"Heat & dry spell alert for {district_name}: only {total_rain:.1f} mm rain expected "
        f"over the next 7 days (up to {peak_temp:.1f}°C). Please water your sapling deeply today."
    )
    fallback_ta = (
        f"{district_name} மாவட்டத்திற்கு வெப்ப & வறட்சி எச்சரிக்கை: அடுத்த 7 நாட்களில் "
        f"{total_rain:.1f} மிமீ மழை மட்டுமே ({peak_temp:.1f}°C வரை). இன்றே உங்கள் மரக்கன்றுக்கு நீர் ஊற்றவும்."
    )
    if not get_gemini_api_key():
        return fallback_en, fallback_ta

    target_ta = lang == "ta"
    lang_instr = "Write in clear Tamil only." if target_ta else "Write in clear, simple English."
    prompt = (
        f"You are a Tamil Nadu forestry officer. The 7-day forecast for {district_name} shows only "
        f"{total_rain:.1f} mm of rain and high temperatures up to {peak_temp:.1f}°C. "
        f"Write a short 2-sentence in-app alert telling the citizen to water their young planted tree. "
        f"{lang_instr} Do not use markdown."
    )
    try:
        text = call_gemini_text(prompt, temperature=0.3).strip()
        if text:
            if target_ta:
                return fallback_en, text
            return text, fallback_ta
    except Exception as exc:
        print(f"[Tree Health Alert Gemini ERROR] {exc}", flush=True)
    return fallback_en, fallback_ta


class WeatherCheckRequest(BaseModel):
    lang: str = "en"


@router.post("/check-alerts")
async def run_weather_check(req: WeatherCheckRequest | None = None):
    """Fetch 7-day Open-Meteo forecast once per active district and send watering alerts if hot & dry."""
    lang = req.lang if req else "en"
    with get_db() as conn:
        active_rows = conn.execute(
            """SELECT p.id AS planting_id, p.user_id, p.district_id, p.lat, p.lng,
                      d.name AS district_name
               FROM plantings p
               JOIN districts d ON d.id = p.district_id
               WHERE p.status = 'active'
               ORDER BY p.district_id, p.id"""
        ).fetchall()

    if not active_rows:
        return {"districts_checked": 0, "alerts_sent": 0, "alerts": []}

    by_district: dict[int, list[dict]] = {}
    for row in active_rows:
        r = dict(row)
        by_district.setdefault(r["district_id"], []).append(r)

    created_alerts: list[dict] = []
    districts_checked = 0
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    for did, plantings_in_dist in by_district.items():
        anchor = plantings_in_dist[0]
        try:
            forecast = await fetch_weather(anchor["lat"], anchor["lng"], forecast_days=7)
            districts_checked += 1
        except Exception as exc:
            print(f"[Tree Health Alert Open-Meteo ERROR] district={anchor['district_name']}: {exc}", flush=True)
            continue

        daily = forecast.get("daily") or {}
        rains = [float(x or 0.0) for x in (daily.get("precipitation_sum") or [])]
        temps = [float(x or 0.0) for x in (daily.get("temperature_2m_max") or [])]
        if not temps:
            continue

        total_rain = sum(rains)
        peak_temp = max(temps)
        avg_temp = sum(temps) / len(temps)

        # Little rain (< 5 mm over 7 days) and high temperature (peak >= 31°C or avg >= 30°C)
        if total_rain < 5.0 and (peak_temp >= 31.0 or avg_temp >= 30.0):
            reason = f"7-day forecast: {total_rain:.1f} mm rain, peak {peak_temp:.1f}°C"
            msg_en, msg_ta = _generate_health_alert_message(
                anchor["district_name"], total_rain, peak_temp, lang
            )
            display_msg = msg_ta if lang == "ta" else msg_en

            with get_db() as conn:
                for p in plantings_in_dist:
                    conn.execute(
                        """INSERT INTO notifications (user_id, planting_id, type, message_en, message_ta)
                           VALUES (?, ?, 'general', ?, ?)""",
                        (p["user_id"], p["planting_id"], msg_en, msg_ta),
                    )
                conn.execute(
                    """INSERT INTO weather_alerts
                       (district_id, district_name, reason, message, user_id, planting_id, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (
                        did,
                        anchor["district_name"],
                        reason,
                        display_msg,
                        anchor["user_id"],
                        anchor["planting_id"],
                        now_str,
                    ),
                )
            created_alerts.append({
                "district_id": did,
                "district_name": anchor["district_name"],
                "reason": reason,
                "message": display_msg,
                "affected_plantings": len(plantings_in_dist),
                "created_at": now_str,
            })

    return {
        "districts_checked": districts_checked,
        "alerts_sent": len(created_alerts),
        "alerts": created_alerts,
    }


@router.get("/alerts")
def list_weather_alerts(limit: int = 50):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT id, district_id, district_name, reason, message, created_at
               FROM weather_alerts
               ORDER BY created_at DESC, id DESC
               LIMIT ?""",
            (max(1, min(limit, 100)),),
        ).fetchall()
    return [dict(r) for r in rows]
