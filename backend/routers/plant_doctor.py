"""
Green Pledge – Plant Doctor router (Gemini Vision disease detection)
Accepts plant/leaf photos, validates file type & 5 MB size limit,
calls Gemini Vision for organic remedies in English or Tamil, stores history.
"""

import json
import sqlite3
import traceback
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from config import UPLOAD_DIR
from database import get_db
from gemini_vision import (
    GeminiVisionError,
    ImageValidationError,
    analyze_plant_disease,
    get_gemini_api_key,
    validate_uploaded_image,
)

router = APIRouter(prefix="/plant-doctor", tags=["plant-doctor"])

DOCTOR_UPLOAD_DIR = Path(UPLOAD_DIR) / "plant_doctor"
DOCTOR_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _parse_optional_int(value: str | int | None) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    s = str(value).strip()
    if not s or s.lower() in ("null", "none", "undefined"):
        return None
    try:
        return int(s)
    except ValueError:
        return None


def _build_image_url(image_path: str | None) -> str:
    cleaned = (image_path or "").replace("\\", "/").lstrip("/")
    if cleaned.startswith("uploads/"):
        cleaned = cleaned[len("uploads/"):]
    return f"/uploads/{cleaned}" if cleaned else ""

DISCLAIMER_EN = (
    "This is an AI suggestion, not a confirmed diagnosis. "
    "For serious problems, contact your local agriculture or forest officer."
)
DISCLAIMER_TA = (
    "இது ஒரு AI பரிந்துரை மட்டுமே, உறுதிப்படுத்தப்பட்ட நோயறிதல் அல்ல. "
    "தீவிர பிரச்சினைகளுக்கு உங்கள் உள்ளூர் வேளாண் அல்லது வனத்துறை அதிகாரியைத் தொடர்பு கொள்ளுங்கள்."
)
UNCLEAR_MSG_EN = (
    "We could not clearly identify a plant or leaf issue from this photo. "
    "Please retake the photo in bright natural light, holding the camera close to the affected leaf or stem."
)
UNCLEAR_MSG_TA = (
    "இந்தப் புகைப்படத்தில் தாவரம் அல்லது இலையின் பிரச்சினையைத் தெளிவாக கண்டறிய முடியவில்லை. "
    "தயவுசெய்து நல்ல வெளிச்சத்தில், பாதிக்கப்பட்ட இலை அல்லது தண்டுக்கு அருகில் வைத்து மீண்டும் புகைப்படம் எடுக்கவும்."
)


@router.post("/analyze")
async def analyze_plant(
    photo: UploadFile | None = File(None),
    file: UploadFile | None = File(None),
    language: str = Form("en"),
    user_id: str | None = Form(None),
    planting_id: str | None = Form(None),
):
    """Validate image, analyze with Gemini Vision, save diagnosis history."""
    upload = photo or file
    if not upload:
        raise HTTPException(400, "Please upload an image file (JPG, PNG, or WebP).")

    parsed_uid = _parse_optional_int(user_id)
    parsed_pid = _parse_optional_int(planting_id)

    lang = "ta" if language.lower().strip() == "ta" else "en"
    raw_bytes = await upload.read()

    # 1. File type + 5 MB size + image integrity check
    try:
        mime_type, norm_ext = validate_uploaded_image(
            raw_bytes, upload.filename, upload.content_type
        )
    except ImageValidationError as exc:
        raise HTTPException(exc.status_code, exc.message)

    # 2. Helpful message if Gemini API key is missing
    if not get_gemini_api_key():
        msg = (
            "Gemini API விசை அமைக்கப்படவில்லை. Plant Doctor வசதியைப் பயன்படுத்த backend/.env கோப்பில் GEMINI_API_KEY சேர்க்கவும்."
            if lang == "ta"
            else "Gemini API key is not configured. Please add GEMINI_API_KEY to backend/.env to enable Plant Doctor."
        )
        raise HTTPException(503, msg)

    # 3. Call Gemini Vision
    try:
        diagnosis = analyze_plant_disease(raw_bytes, mime_type, lang)
    except GeminiVisionError as exc:
        raise HTTPException(exc.status_code, exc.message)
    except Exception:
        msg = (
            "தாவரத்தைப் பகுப்பாய்வு செய்வதில் எதிர்பாராத பிழை ஏற்பட்டது. சற்று நேரம் கழித்து மீண்டும் முயற்சிக்கவும்."
            if lang == "ta"
            else "Unexpected error while analysing the plant photo. Please try again."
        )
        raise HTTPException(503, msg)

    # 4. Save validated photo under uploads/plant_doctor/
    filename = f"diag_{uuid.uuid4().hex[:12]}{norm_ext}"
    rel_path = f"plant_doctor/{filename}"
    dest = DOCTOR_UPLOAD_DIR / filename
    dest.write_bytes(raw_bytes)

    image_url = _build_image_url(rel_path)
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    disclaimer = DISCLAIMER_TA if lang == "ta" else DISCLAIMER_EN
    unclear_msg = (
        (UNCLEAR_MSG_TA if lang == "ta" else UNCLEAR_MSG_EN)
        if not diagnosis["is_plant_clear"]
        else None
    )

    if not diagnosis["is_plant_clear"]:
        problem_to_save = unclear_msg or ""
        plant_name_save = ""
    else:
        problem_to_save = diagnosis["problem"]
        plant_name_save = diagnosis["plant_name"]

    # 5. Sanitise optional foreign keys & persist in SQLite
    try:
        with get_db() as conn:
            valid_uid = None
            if parsed_uid is not None:
                row = conn.execute("SELECT id FROM users WHERE id=?", (parsed_uid,)).fetchone()
                valid_uid = row["id"] if row else None
                if valid_uid is None:
                    print(f"[Plant Doctor WARN] Ignoring unknown user_id={parsed_uid}", flush=True)

            valid_pid = None
            if parsed_pid is not None:
                row = conn.execute("SELECT id FROM plantings WHERE id=?", (parsed_pid,)).fetchone()
                valid_pid = row["id"] if row else None

            result_payload = {
                "id": None,
                "user_id": valid_uid,
                "planting_id": valid_pid,
                "image_path": rel_path,
                "image_url": image_url,
                "is_plant_clear": diagnosis["is_plant_clear"],
                "plant_name": diagnosis["plant_name"],
                "health_status": diagnosis["health_status"],
                "problem": diagnosis["problem"],
                "cause": diagnosis["cause"],
                "treatment_steps": diagnosis["treatment_steps"],
                "prevention_tips": diagnosis["prevention_tips"],
                "unclear_message": unclear_msg,
                "disclaimer": disclaimer,
                "language": lang,
                "created_at": created_at,
            }

            conn.execute(
                """
                INSERT INTO plant_diagnoses
                  (user_id, planting_id, image_path, plant_name, health_status,
                   problem, cause, treatment_json, prevention_json, result_json,
                   language, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                (
                    valid_uid,
                    valid_pid,
                    rel_path,
                    plant_name_save,
                    diagnosis["health_status"],
                    problem_to_save,
                    diagnosis["cause"],
                    json.dumps(diagnosis["treatment_steps"], ensure_ascii=False),
                    json.dumps(diagnosis["prevention_tips"], ensure_ascii=False),
                    json.dumps(result_payload, ensure_ascii=False),
                    lang,
                    created_at,
                ),
            )
            diag_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            result_payload["id"] = diag_id
            conn.execute(
                "UPDATE plant_diagnoses SET result_json=? WHERE id=?",
                (json.dumps(result_payload, ensure_ascii=False), diag_id),
            )
            conn.commit()
    except sqlite3.Error as exc:
        print(f"[Plant Doctor SQL ERROR] Failed to save diagnosis: {exc}", flush=True)
        traceback.print_exc()
        raise HTTPException(500, f"Failed to save diagnosis history: {exc}")

    return result_payload


@router.get("/history")
def diagnosis_history(
    user_id: int | None = None,
    planting_id: int | None = None,
    limit: int = 20,
):
    """Return past plant diagnoses, newest first."""
    clauses = []
    params: list = []
    if user_id is not None:
        clauses.append("pd.user_id = ?")
        params.append(user_id)
    if planting_id is not None:
        clauses.append("pd.planting_id = ?")
        params.append(planting_id)

    where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    params.append(max(1, min(limit, 100)))

    try:
        with get_db() as conn:
            rows = conn.execute(
                f"""
                SELECT pd.*,
                       s.name_en AS planting_species_en,
                       s.name_ta AS planting_species_ta,
                       d.name    AS planting_district
                FROM plant_diagnoses pd
                LEFT JOIN plantings p ON p.id = pd.planting_id
                LEFT JOIN species   s ON s.id = p.species_id
                LEFT JOIN districts d ON d.id = p.district_id
                {where_sql}
                ORDER BY REPLACE(pd.created_at, 'T', ' ') DESC, pd.id DESC
                LIMIT ?
                """,
                params,
            ).fetchall()
    except sqlite3.Error as exc:
        print(f"[Plant Doctor SQL ERROR] Failed to load history: {exc}", flush=True)
        traceback.print_exc()
        raise HTTPException(500, f"Failed to load diagnosis history: {exc}")

    items = []
    for r in rows:
        item = dict(r)
        image_url = _build_image_url(item.get("image_path"))
        item["image_url"] = image_url

        try:
            item["treatment_steps"] = json.loads(item.get("treatment_json") or "[]")
        except Exception:
            item["treatment_steps"] = []
        try:
            item["prevention_tips"] = json.loads(item.get("prevention_json") or "[]")
        except Exception:
            item["prevention_tips"] = []

        parsed_result = None
        raw_result_json = item.get("result_json")
        if raw_result_json:
            try:
                parsed_result = json.loads(raw_result_json)
            except Exception:
                parsed_result = None

        if not isinstance(parsed_result, dict):
            row_lang = "ta" if item.get("language") == "ta" else "en"
            is_clear = item.get("health_status") != "unclear"
            parsed_result = {
                "id": item.get("id"),
                "user_id": item.get("user_id"),
                "planting_id": item.get("planting_id"),
                "image_path": item.get("image_path"),
                "image_url": image_url,
                "is_plant_clear": is_clear,
                "plant_name": item.get("plant_name") or "",
                "health_status": item.get("health_status") or "unclear",
                "problem": item.get("problem") or "",
                "cause": item.get("cause") or "",
                "treatment_steps": item["treatment_steps"],
                "prevention_tips": item["prevention_tips"],
                "unclear_message": (
                    (UNCLEAR_MSG_TA if row_lang == "ta" else UNCLEAR_MSG_EN)
                    if not is_clear
                    else None
                ),
                "disclaimer": DISCLAIMER_TA if row_lang == "ta" else DISCLAIMER_EN,
                "language": row_lang,
                "created_at": str(item.get("created_at") or ""),
            }
            item["result_json"] = json.dumps(parsed_result, ensure_ascii=False)

        item["result"] = parsed_result
        items.append(item)
    return items
