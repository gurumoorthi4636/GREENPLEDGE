"""
Green Pledge – Growth Analysis router (Day 1 to Day 30 tracking)
Provides background AI photo scoring on checkpoint upload + GET timeline,
score progression chart data, and multi-photo comparison via Gemini Vision.
Never blocks checkpoint uploads or changes completion/50m rules.
"""

from pathlib import Path
from fastapi import APIRouter, HTTPException
from config import UPLOAD_DIR
from database import get_db
from gemini_vision import (
    analyze_checkpoint_growth,
    check_same_tree,
    compare_checkpoint_growth,
    get_gemini_api_key,
)

router = APIRouter(prefix="/growth-analysis", tags=["growth-analysis"])

UPLOAD_ROOT = Path(UPLOAD_DIR)

UNAVAILABLE_EN = "Not available right now"
UNAVAILABLE_TA = "தற்போது கிடைக்கவில்லை"

DISCLAIMER_EN = (
    "This is an AI estimate, not a confirmed measurement. "
    "For serious problems, contact your local agriculture or forest officer."
)
DISCLAIMER_TA = (
    "இது ஒரு AI மதிப்பீடு மட்டுமே, உறுதிப்படுத்தப்பட்ட அளவீடு அல்ல. "
    "தீவிர பிரச்சினைகளுக்கு உங்கள் உள்ளூர் வேளாண் அல்லது வனத்துறை அதிகாரியைத் தொடர்பு கொள்ளுங்கள்."
)

EXT_TO_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def _read_checkpoint_image(photo_path: str | None) -> tuple[bytes, str] | None:
    if not photo_path:
        return None
    full = UPLOAD_ROOT / photo_path
    if not full.exists() or not full.is_file():
        return None
    mime = EXT_TO_MIME.get(full.suffix.lower(), "image/jpeg")
    try:
        return full.read_bytes(), mime
    except Exception:
        return None


def _save_unavailable(checkpoint_id: int):
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO checkpoint_analyses
              (checkpoint_id, health_status, growth_score, condition, condition_ta, observation, observation_ta)
            VALUES (?, 'unavailable', NULL, ?, ?, ?, ?)
            ON CONFLICT(checkpoint_id) DO UPDATE SET
              health_status  = excluded.health_status,
              growth_score   = excluded.growth_score,
              condition      = excluded.condition,
              condition_ta   = excluded.condition_ta,
              observation    = excluded.observation,
              observation_ta = excluded.observation_ta
            """,
            (checkpoint_id, UNAVAILABLE_EN, UNAVAILABLE_TA, UNAVAILABLE_EN, UNAVAILABLE_TA),
        )


def process_checkpoint_analysis(
    checkpoint_id: int,
    planting_id: int,
    day: int,
    file_path: str,
    species_name: str,
    language: str = "en",
):
    """
    Background task run after checkpoint upload completes.
    Analyses single checkpoint photo and updates multi-photo comparison if >= 2 checkpoints exist.
    Never raises so uploads are never delayed or broken.
    """
    try:
        if not get_gemini_api_key():
            _save_unavailable(checkpoint_id)
            return

        p = Path(file_path)
        if not p.exists():
            _save_unavailable(checkpoint_id)
            return

        raw_bytes = p.read_bytes()
        mime = EXT_TO_MIME.get(p.suffix.lower(), "image/jpeg")
        res = analyze_checkpoint_growth(raw_bytes, mime, day, species_name)

        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO checkpoint_analyses
                  (checkpoint_id, health_status, growth_score, condition, condition_ta, observation, observation_ta)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(checkpoint_id) DO UPDATE SET
                  health_status  = excluded.health_status,
                  growth_score   = excluded.growth_score,
                  condition      = excluded.condition,
                  condition_ta   = excluded.condition_ta,
                  observation    = excluded.observation,
                  observation_ta = excluded.observation_ta
                """,
                (
                    checkpoint_id,
                    res["health_status"],
                    res["growth_score"],
                    res["condition"],
                    res["condition_ta"],
                    res["observation"],
                    res["observation_ta"],
                ),
            )

        # Pre-compute multi-photo comparison in the requested language if >= 2 photos exist
        _compute_and_cache_comparison(planting_id, species_name, language)

        # Feature 6: Same Tree Check on Day 15 / Day 30 uploads
        if day in (15, 30):
            _run_same_tree_check(checkpoint_id, planting_id, raw_bytes, mime, language)
    except Exception:
        try:
            _save_unavailable(checkpoint_id)
        except Exception:
            pass


def _run_same_tree_check(
    checkpoint_id: int,
    planting_id: int,
    new_bytes: bytes,
    new_mime: str,
    language: str,
):
    lang_code = "ta" if language == "ta" else "en"
    unavailable_reason = UNAVAILABLE_TA if lang_code == "ta" else UNAVAILABLE_EN
    try:
        with get_db() as conn:
            day1_row = conn.execute(
                "SELECT photo_path FROM checkpoints WHERE planting_id=? AND day=1",
                (planting_id,),
            ).fetchone()
        if not day1_row or not get_gemini_api_key():
            with get_db() as conn:
                conn.execute(
                    "UPDATE checkpoint_analyses SET same_tree='unavailable', same_tree_confidence=NULL, same_tree_reason=? WHERE checkpoint_id=?",
                    (unavailable_reason, checkpoint_id),
                )
            return

        loaded_day1 = _read_checkpoint_image(day1_row["photo_path"])
        if not loaded_day1:
            return

        st = check_same_tree(loaded_day1[0], loaded_day1[1], new_bytes, new_mime, lang_code)
        verdict = st["same_tree"]
        conf = st["confidence"]
        reason = st["reason"] or unavailable_reason

        is_mismatch = verdict == "no" or (verdict == "unsure" and conf < 50)
        with get_db() as conn:
            conn.execute(
                """UPDATE checkpoint_analyses
                   SET same_tree=?, same_tree_confidence=?, same_tree_reason=?
                   WHERE checkpoint_id=?""",
                (verdict, conf, reason, checkpoint_id),
            )
            if is_mismatch:
                conn.execute(
                    "UPDATE checkpoints SET location_ok=0, verification_status='FLAGGED' WHERE id=?",
                    (checkpoint_id,),
                )
                done_count = conn.execute(
                    "SELECT COUNT(*) FROM checkpoints WHERE planting_id=?", (planting_id,)
                ).fetchone()[0]
                if done_count >= 3:
                    conn.execute(
                        "UPDATE plantings SET status='flagged' WHERE id=?", (planting_id,)
                    )
    except Exception as exc:
        print(f"[Same Tree Check Gemini ERROR] {exc}", flush=True)
        try:
            with get_db() as conn:
                conn.execute(
                    "UPDATE checkpoint_analyses SET same_tree='unavailable', same_tree_confidence=NULL, same_tree_reason=? WHERE checkpoint_id=?",
                    (unavailable_reason, checkpoint_id),
                )
        except Exception:
            pass


def _compute_and_cache_comparison(planting_id: int, species_name: str, lang: str) -> dict | None:
    lang_code = "ta" if lang == "ta" else "en"
    if not get_gemini_api_key():
        return None

    with get_db() as conn:
        cps = conn.execute(
            "SELECT day, photo_path FROM checkpoints WHERE planting_id=? ORDER BY day ASC",
            (planting_id,),
        ).fetchall()

    images_with_days: list[tuple[int, bytes, str]] = []
    for cp in cps:
        loaded = _read_checkpoint_image(cp["photo_path"])
        if loaded:
            images_with_days.append((cp["day"], loaded[0], loaded[1]))

    if len(images_with_days) < 2:
        return None

    try:
        comp = compare_checkpoint_growth(images_with_days, species_name, lang_code)
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO growth_comparisons
                  (planting_id, checkpoint_count, language, trend, explanation, care_tip)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(planting_id, checkpoint_count, language) DO UPDATE SET
                  trend       = excluded.trend,
                  explanation = excluded.explanation,
                  care_tip    = excluded.care_tip
                """,
                (
                    planting_id,
                    len(cps),
                    lang_code,
                    comp["trend"],
                    comp["explanation"],
                    comp["care_tip"],
                ),
            )
        return comp
    except Exception:
        return None


@router.get("/{planting_id}")
def get_growth_analysis(planting_id: int, lang: str = "en"):
    """Return Day 1 / Day 15 / Day 30 timeline, growth score chart data, and comparison."""
    lang_code = "ta" if lang.lower().strip() == "ta" else "en"
    unavailable_text = UNAVAILABLE_TA if lang_code == "ta" else UNAVAILABLE_EN

    with get_db() as conn:
        planting = conn.execute(
            """
            SELECT p.id, p.user_id, p.status, p.planted_at,
                   s.name_en AS species_name, s.name_ta AS species_name_ta,
                   d.name    AS district_name
            FROM plantings p
            JOIN species s   ON s.id = p.species_id
            JOIN districts d ON d.id = p.district_id
            WHERE p.id = ?
            """,
            (planting_id,),
        ).fetchone()
        if not planting:
            raise HTTPException(404, "Planting not found")

        cp_rows = conn.execute(
            """
            SELECT c.id AS checkpoint_id, c.day, c.photo_path, c.location_ok, c.uploaded_at,
                   ca.health_status, ca.growth_score, ca.condition, ca.condition_ta,
                   ca.observation, ca.observation_ta, ca.created_at AS analyzed_at
            FROM checkpoints c
            LEFT JOIN checkpoint_analyses ca ON ca.checkpoint_id = c.id
            WHERE c.planting_id = ?
            ORDER BY c.day ASC
            """,
            (planting_id,),
        ).fetchall()

        cp_count = len(cp_rows)
        cached_comp = conn.execute(
            """
            SELECT trend, explanation, care_tip, created_at
            FROM growth_comparisons
            WHERE planting_id = ? AND checkpoint_count = ? AND language = ?
            """,
            (planting_id, cp_count, lang_code),
        ).fetchone()

    cp_by_day = {row["day"]: dict(row) for row in cp_rows}
    timeline = []
    chart_data = []

    for day in (1, 15, 30):
        cp = cp_by_day.get(day)
        if not cp:
            timeline.append({
                "day": day,
                "status": "pending",
                "uploaded": False,
                "photo_url": None,
                "health_status": None,
                "growth_score": None,
                "condition": None,
                "observation": None,
                "pending_note": (
                    f"நாள் {day} புகைப்படம் இன்னும் பதிவேற்றப்படவில்லை."
                    if lang_code == "ta"
                    else f"Day {day} photo not uploaded yet."
                ),
            })
            continue

        photo_url = f"/uploads/{cp['photo_path']}" if cp.get("photo_path") else None
        has_valid_analysis = bool(cp.get("health_status") and cp["health_status"] != "unavailable")

        if has_valid_analysis:
            cond = (cp.get("condition_ta") or cp.get("condition")) if lang_code == "ta" else cp.get("condition")
            obs = (cp.get("observation_ta") or cp.get("observation")) if lang_code == "ta" else cp.get("observation")
            timeline.append({
                "day": day,
                "checkpoint_id": cp["checkpoint_id"],
                "status": "analyzed",
                "uploaded": True,
                "uploaded_at": str(cp["uploaded_at"]),
                "photo_url": photo_url,
                "location_ok": bool(cp.get("location_ok", 1)),
                "health_status": cp["health_status"],
                "growth_score": cp["growth_score"],
                "condition": cond,
                "observation": obs,
            })
            if cp["growth_score"] is not None:
                chart_data.append({
                    "day": day,
                    "label": f"நாள் {day}" if lang_code == "ta" else f"Day {day}",
                    "growth_score": cp["growth_score"],
                })
        else:
            timeline.append({
                "day": day,
                "checkpoint_id": cp["checkpoint_id"],
                "status": "unavailable",
                "uploaded": True,
                "uploaded_at": str(cp["uploaded_at"]),
                "photo_url": photo_url,
                "location_ok": bool(cp.get("location_ok", 1)),
                "health_status": "unavailable",
                "growth_score": None,
                "condition": unavailable_text,
                "observation": unavailable_text,
            })

    # Comparison section (when at least 2 checkpoints exist)
    eligible_for_comparison = cp_count >= 2
    if not eligible_for_comparison:
        comparison = {
            "eligible": False,
            "available": False,
            "trend": None,
            "explanation": None,
            "care_tip": None,
            "message": (
                "வளர்ச்சி ஒப்பீட்டைப் பார்க்க குறைந்தது 2 சோதனைப் புகைப்படங்களை பதிவேற்றவும்."
                if lang_code == "ta"
                else "Upload at least 2 checkpoint photos to unlock AI growth comparison."
            ),
        }
    elif cached_comp:
        comparison = {
            "eligible": True,
            "available": True,
            "trend": cached_comp["trend"],
            "explanation": cached_comp["explanation"],
            "care_tip": cached_comp["care_tip"],
            "message": None,
        }
    else:
        # Attempt on-demand comparison if Gemini key & local image files exist
        fresh = _compute_and_cache_comparison(planting_id, planting["species_name"], lang_code)
        if fresh:
            comparison = {
                "eligible": True,
                "available": True,
                "trend": fresh["trend"],
                "explanation": fresh["explanation"],
                "care_tip": fresh["care_tip"],
                "message": None,
            }
        else:
            comparison = {
                "eligible": True,
                "available": False,
                "trend": None,
                "explanation": None,
                "care_tip": None,
                "message": unavailable_text,
            }

    return {
        "planting_id": planting_id,
        "species_name": planting["species_name"],
        "species_name_ta": planting["species_name_ta"],
        "district_name": planting["district_name"],
        "checkpoints_uploaded": cp_count,
        "timeline": timeline,
        "chart_data": chart_data,
        "comparison": comparison,
        "disclaimer": DISCLAIMER_TA if lang_code == "ta" else DISCLAIMER_EN,
    }


@router.post("/{planting_id}/refresh")
def refresh_growth_analysis(planting_id: int, lang: str = "en"):
    """Optionally retry Gemini analysis for checkpoints that were previously unavailable."""
    with get_db() as conn:
        planting = conn.execute(
            """
            SELECT p.id, s.name_en AS species_name
            FROM plantings p
            JOIN species s ON s.id = p.species_id
            WHERE p.id = ?
            """,
            (planting_id,),
        ).fetchone()
        if not planting:
            raise HTTPException(404, "Planting not found")

        cps = conn.execute(
            """
            SELECT c.id AS checkpoint_id, c.day, c.photo_path, ca.health_status
            FROM checkpoints c
            LEFT JOIN checkpoint_analyses ca ON ca.checkpoint_id = c.id
            WHERE c.planting_id = ?
            ORDER BY c.day ASC
            """,
            (planting_id,),
        ).fetchall()

    for cp in cps:
        if not cp["health_status"] or cp["health_status"] == "unavailable":
            loaded = _read_checkpoint_image(cp["photo_path"])
            if loaded and get_gemini_api_key():
                process_checkpoint_analysis(
                    cp["checkpoint_id"],
                    planting_id,
                    cp["day"],
                    str(UPLOAD_ROOT / cp["photo_path"]),
                    planting["species_name"],
                    lang,
                )

    return get_growth_analysis(planting_id, lang)
