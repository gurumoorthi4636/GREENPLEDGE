"""
Green Pledge – Plantings router
Core 30-day planting + checkpoint upload flow with GPS anchor verification and EXIF check.
"""

import io
import math
import random
import string
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from PIL import ExifTags, Image
from pydantic import BaseModel

from config import LOCATION_CHECK_METRES, UPLOAD_DIR
from database import get_db, haversine_metres, location_ok
from routers.growth_analysis import process_checkpoint_analysis

router = APIRouter(prefix="/plantings", tags=["plantings"])

UPLOAD_PATH = Path(UPLOAD_DIR)
UPLOAD_PATH.mkdir(parents=True, exist_ok=True)

CHECKPOINT_DAYS = [1, 15, 30]
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
EXT_BY_PIL_FORMAT = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
MAX_PHOTO_BYTES = 10 * 1024 * 1024


# ── Helpers ────────────────────────────────────────────────────────────────

def _parse_utc_dt(value: str | None) -> datetime:
    if not value:
        return datetime.utcnow()
    cleaned = value.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1]
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _format_iso_utc(value: str | None) -> str | None:
    if not value:
        return None
    dt = _parse_utc_dt(value)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _utc_now_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _resolve_captured_at(captured_at: str | None) -> str:
    """Use client-supplied ISO capture time when valid, otherwise server UTC time. Rejects future timestamps."""
    if not captured_at or not str(captured_at).strip():
        return _utc_now_str()
    try:
        dt = _parse_utc_dt(str(captured_at).strip())
        if dt > datetime.utcnow() + timedelta(minutes=5):
            raise HTTPException(400, "Capture timestamp cannot be in the future.")
        return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    except HTTPException:
        raise
    except Exception:
        return _utc_now_str()


def _validate_coords(lat: float | None, lng: float | None) -> tuple[float, float]:
    if lat is None or lng is None:
        raise HTTPException(400, "Fresh GPS coordinates (latitude and longitude) are required.")
    if math.isnan(lat) or math.isnan(lng) or not (-90.0 <= lat <= 90.0) or not (-180.0 <= lng <= 180.0):
        raise HTTPException(400, "Invalid GPS coordinates provided.")
    return float(lat), float(lng)


def _validate_photo(raw_bytes: bytes, content_type: str | None, filename: str | None) -> str:
    if not raw_bytes:
        raise HTTPException(400, "Uploaded photo file is empty.")
    if len(raw_bytes) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "Photo must be smaller than 10 MB.")

    mime = (content_type or "").lower().split(";")[0].strip()
    if mime and mime not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, "Only JPEG, PNG or WebP photos are allowed.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            img.verify()
    except Exception:
        raise HTTPException(400, "Invalid image file. Please upload a valid JPEG, PNG, or WebP photo.")

    if fmt not in EXT_BY_PIL_FORMAT:
        raise HTTPException(400, "Only JPEG, PNG or WebP photos are allowed.")
    return EXT_BY_PIL_FORMAT[fmt]


def _ratio_to_float(val) -> float:
    if isinstance(val, tuple) and len(val) == 2:
        num, den = val
        return float(num) / float(den) if den else 0.0
    return float(val)


def _dms_to_deg(dms, ref: str | bytes | None) -> float | None:
    if not dms or len(dms) != 3:
        return None
    try:
        deg = _ratio_to_float(dms[0]) + _ratio_to_float(dms[1]) / 60.0 + _ratio_to_float(dms[2]) / 3600.0
    except Exception:
        return None
    ref_str = ref.decode("ascii", "ignore") if isinstance(ref, bytes) else str(ref or "")
    if ref_str.strip().upper() in ("S", "W"):
        deg = -deg
    if math.isnan(deg):
        return None
    return round(deg, 7)


def _extract_exif_gps(raw_bytes: bytes) -> tuple[float | None, float | None]:
    """Read EXIF GPS latitude/longitude from image bytes if present."""
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            exif = img.getexif()
            gps_ifd = None
            if exif:
                try:
                    gps_ifd = exif.get_ifd(0x8825)
                except Exception:
                    gps_ifd = None
            if not gps_ifd and hasattr(img, "_getexif"):
                legacy = img._getexif() or {}
                for tag_id, val in legacy.items():
                    if ExifTags.TAGS.get(tag_id) == "GPSInfo" and isinstance(val, dict):
                        gps_ifd = val
                        break
            if not gps_ifd:
                return None, None

            gps_named = {ExifTags.GPSTAGS.get(k, k): v for k, v in gps_ifd.items()}
            lat = _dms_to_deg(gps_named.get("GPSLatitude"), gps_named.get("GPSLatitudeRef"))
            lng = _dms_to_deg(gps_named.get("GPSLongitude"), gps_named.get("GPSLongitudeRef"))
            if lat is None or lng is None:
                return None, None
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
                return None, None
            return lat, lng
    except Exception:
        return None, None


def _reverse_geocode_place(lat: float, lng: float) -> str:
    """Best-effort OpenStreetMap Nominatim reverse geocode fallback."""
    try:
        with httpx.Client(timeout=2.5) as client:
            resp = client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={"format": "jsonv2", "lat": lat, "lon": lng, "zoom": 18, "addressdetails": 1},
                headers={"User-Agent": "GreenPledgeTN/1.0"},
            )
            if resp.status_code != 200:
                return ""
            data = resp.json()
            addr = data.get("address") or {}
            parts = [
                addr.get("neighbourhood") or addr.get("suburb") or addr.get("village") or addr.get("hamlet") or addr.get("road"),
                addr.get("town") or addr.get("city") or addr.get("state_district") or addr.get("county"),
                addr.get("state"),
            ]
            short = ", ".join(dict.fromkeys(p for p in parts if p))
            return short or str(data.get("display_name") or "")[:160]
    except Exception:
        return ""


def _enrich_planting(p: dict, conn, planting_number: int | None = None) -> dict:
    """Add full checkpoint info, distance/verification badges, adoption & same-tree details."""
    cps = conn.execute(
        """SELECT c.id, c.day, c.photo_path, c.lat, c.lng, c.place_name, c.distance_metres,
                  c.location_ok, c.verification_status, c.exif_lat, c.exif_lng,
                  c.exif_distance_metres, c.uploaded_by, c.captured_at, c.uploaded_at,
                  uu.name AS uploaded_by_name,
                  ca.same_tree, ca.same_tree_confidence, ca.same_tree_reason
           FROM checkpoints c
           LEFT JOIN users uu ON uu.id = c.uploaded_by
           LEFT JOIN checkpoint_analyses ca ON ca.checkpoint_id = c.id
           WHERE c.planting_id=? ORDER BY c.day""",
        (p["id"],),
    ).fetchall()

    enriched_cps = []
    for c in cps:
        cd = dict(c)
        rel = (cd.get("photo_path") or "").replace("\\", "/").lstrip("/")
        cd["photo_url"] = f"/uploads/{rel}" if rel else ""
        if cd.get("distance_metres") is None and cd.get("lat") is not None and cd.get("lng") is not None:
            cd["distance_metres"] = round(
                haversine_metres(p["lat"], p["lng"], cd["lat"], cd["lng"]), 1
            )
        loc_ok_bool = bool(cd.get("location_ok", 1))
        cd["location_ok"] = 1 if loc_ok_bool else 0
        cd["verification_status"] = cd.get("verification_status") or (
            "VERIFIED" if loc_ok_bool else "FLAGGED"
        )
        cd["uploaded_at"] = _format_iso_utc(cd.get("uploaded_at"))
        cd["captured_at"] = _format_iso_utc(cd.get("captured_at")) or cd["uploaded_at"]
        enriched_cps.append(cd)

    p["checkpoints"] = enriched_cps
    done_days = {c["day"] for c in enriched_cps}
    p["progress"] = {
        "day1":  1 in done_days,
        "day15": 15 in done_days,
        "day30": 30 in done_days,
    }

    owner_row = conn.execute("SELECT name FROM users WHERE id=?", (p["user_id"],)).fetchone()
    p["owner_name"] = owner_row["name"] if owner_row else ""

    adopt_row = conn.execute(
        """SELECT a.id AS adoption_id, a.status AS adoption_status, a.adopter_id,
                  au.name AS adopter_name, a.adopted_at
           FROM adoptions a
           LEFT JOIN users au ON au.id = a.adopter_id
           WHERE a.planting_id=?""",
        (p["id"],),
    ).fetchone()
    if adopt_row:
        p["adoption_id"] = adopt_row["adoption_id"]
        p["adoption_status"] = adopt_row["adoption_status"]
        p["adopter_id"] = adopt_row["adopter_id"]
        p["adopter_name"] = adopt_row["adopter_name"]
        p["adopted_at"] = _format_iso_utc(adopt_row["adopted_at"])
    else:
        p["adoption_id"] = None
        p["adoption_status"] = None
        p["adopter_id"] = None
        p["adopter_name"] = None
        p["adopted_at"] = None

    p["tree_guardian_earned"] = (
        p.get("adoption_status") == "adopted" and p.get("status") == "completed"
    )

    planted = _parse_utc_dt(p["planted_at"])
    offset = p.get("demo_offset_days", 0) or 0
    effective_elapsed = max(0, (datetime.utcnow() - planted).days) + offset
    p["days_elapsed"] = effective_elapsed
    p["days_remaining"] = max(0, 30 - effective_elapsed)
    p["planted_at"] = _format_iso_utc(p["planted_at"])

    has_flagged = any(not bool(c["location_ok"]) for c in enriched_cps)
    all_done = {1, 15, 30}.issubset(done_days)
    p["has_flagged_checkpoint"] = has_flagged
    p["all_checkpoints_done"] = all_done
    p["pending_officer_review"] = all_done and (has_flagged or p["status"] == "flagged")
    if planting_number is not None:
        p["planting_number"] = planting_number
    return p


# ── Endpoints ──────────────────────────────────────────────────────────────

class StartPlantingRequest(BaseModel):
    user_id: int
    species_id: int
    district_id: int
    lat: float
    lng: float
    place_name: str = ""


@router.post("/start")
def start_planting(req: StartPlantingRequest):
    lat, lng = _validate_coords(req.lat, req.lng)
    place_name = (req.place_name or "").strip() or _reverse_geocode_place(lat, lng)
    now_str = _utc_now_str()

    with get_db() as conn:
        user = conn.execute("SELECT id FROM users WHERE id=?", (req.user_id,)).fetchone()
        if not user:
            raise HTTPException(404, "User not found")

        species = conn.execute("SELECT id FROM species WHERE id=?", (req.species_id,)).fetchone()
        if not species:
            raise HTTPException(404, "Species not found")

        conn.execute(
            """INSERT INTO plantings
               (user_id, species_id, district_id, lat, lng, place_name, status, planted_at)
               VALUES(?,?,?,?,?,?,'active',?)""",
            (req.user_id, req.species_id, req.district_id, lat, lng, place_name, now_str),
        )
        pid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

        conn.execute(
            """INSERT INTO notifications
               (user_id, planting_id, type, message_en, message_ta)
               VALUES(?,?,'day1',
               'Your tree is planted! Upload your Day 1 photo now.',
               'உங்கள் மரம் நடப்பட்டது! இப்போது நாள் 1 புகைப்படத்தை பதிவேற்றவும்.')""",
            (req.user_id, pid),
        )

        planting = conn.execute(
            """SELECT p.*, s.name_en as species_name, s.name_ta as species_name_ta,
                      s.co2_kg_per_year, d.name as district_name
               FROM plantings p
               JOIN species s ON s.id = p.species_id
               JOIN districts d ON d.id = p.district_id
               WHERE p.id=?""",
            (pid,),
        ).fetchone()
        result = _enrich_planting(dict(planting), conn)

    return {"planting": result, "message": "Planting started! Upload Day 1 photo."}


@router.post("/start-with-photo")
async def start_planting_with_photo(
    background_tasks: BackgroundTasks,
    user_id: int = Form(...),
    species_id: int = Form(...),
    district_id: int = Form(...),
    lat: float | None = Form(None),
    lng: float | None = Form(None),
    place_name: str = Form(""),
    language: str = Form("en"),
    captured_at: str | None = Form(None),
    is_offline_sync: str = Form("0"),
    photo: UploadFile | None = File(None),
):
    """
    Create a new planting with its fixed GPS anchor location AND save Day 1 photo
    as checkpoint 1 in a single atomic transaction.
    """
    anchor_lat, anchor_lng = _validate_coords(lat, lng)
    if not photo:
        raise HTTPException(400, "Day 1 photo is required to start planting.")

    raw_bytes = await photo.read()
    ext = _validate_photo(raw_bytes, photo.content_type, photo.filename)
    exif_lat, exif_lng = _extract_exif_gps(raw_bytes)
    exif_dist = (
        round(haversine_metres(anchor_lat, anchor_lng, exif_lat, exif_lng), 1)
        if (exif_lat is not None and exif_lng is not None)
        else None
    )

    resolved_place = (place_name or "").strip() or _reverse_geocode_place(anchor_lat, anchor_lng)
    checkpoint_time = _resolve_captured_at(captured_at)

    with get_db() as conn:
        user = conn.execute("SELECT id FROM users WHERE id=?", (user_id,)).fetchone()
        if not user:
            raise HTTPException(404, "User not found")

        species = conn.execute(
            "SELECT id, name_en FROM species WHERE id=?", (species_id,)
        ).fetchone()
        if not species:
            raise HTTPException(404, "Species not found")

        district = conn.execute(
            "SELECT id FROM districts WHERE id=?", (district_id,)
        ).fetchone()
        if not district:
            raise HTTPException(404, "District not found")

        # Idempotent duplicate check for offline sync retries
        if captured_at:
            dup = conn.execute(
                """SELECT p.*, s.name_en as species_name, s.name_ta as species_name_ta,
                          s.co2_kg_per_year, d.name as district_name
                   FROM plantings p
                   JOIN species s ON s.id = p.species_id
                   JOIN districts d ON d.id = p.district_id
                   WHERE p.user_id=? AND p.species_id=? AND p.district_id=?
                     AND ABS(p.lat - ?) < 1e-6 AND ABS(p.lng - ?) < 1e-6
                     AND p.planted_at=?
                   LIMIT 1""",
                (user_id, species_id, district_id, anchor_lat, anchor_lng, checkpoint_time),
            ).fetchone()
            if dup:
                return {
                    "planting": _enrich_planting(dict(dup), conn),
                    "message": "Already synced (duplicate ignored).",
                    "duplicate_ignored": True,
                }

        conn.execute(
            """INSERT INTO plantings
               (user_id, species_id, district_id, lat, lng, place_name, status, planted_at)
               VALUES(?,?,?,?,?,?,'active',?)""",
            (user_id, species_id, district_id, anchor_lat, anchor_lng, resolved_place, checkpoint_time),
        )
        pid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

        filename = f"planting_{pid}_day1{ext}"
        file_path = UPLOAD_PATH / filename
        file_path.write_bytes(raw_bytes)

        conn.execute(
            """INSERT INTO checkpoints
               (planting_id, day, photo_path, lat, lng, place_name, distance_metres,
                location_ok, verification_status, exif_lat, exif_lng, exif_distance_metres,
                uploaded_by, captured_at, uploaded_at)
               VALUES(?,?,?,?,?,?,?,1,'VERIFIED',?,?,?,?,?,?)""",
            (
                pid,
                1,
                filename,
                anchor_lat,
                anchor_lng,
                resolved_place,
                0.0,
                exif_lat,
                exif_lng,
                exif_dist,
                user_id,
                checkpoint_time,
                checkpoint_time,
            ),
        )
        checkpoint_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

        conn.execute(
            """INSERT INTO notifications
               (user_id, planting_id, type, message_en, message_ta)
               VALUES(?,?,'day15',
               'Your tree is planted! Day 1 photo verified. Day 15 check unlocks in 15 days.',
               'உங்கள் மரம் நடப்பட்டது! நாள் 1 புகைப்படம் சரிபார்க்கப்பட்டது. நாள் 15 சோதனை 15 நாட்களில் திறக்கும்.')""",
            (user_id, pid),
        )

        planting_row = conn.execute(
            """SELECT p.*, s.name_en as species_name, s.name_ta as species_name_ta,
                      s.co2_kg_per_year, d.name as district_name
               FROM plantings p
               JOIN species s ON s.id = p.species_id
               JOIN districts d ON d.id = p.district_id
               WHERE p.id=?""",
            (pid,),
        ).fetchone()
        result = _enrich_planting(dict(planting_row), conn)

    background_tasks.add_task(
        process_checkpoint_analysis,
        checkpoint_id,
        pid,
        1,
        str(file_path),
        species["name_en"],
        language,
    )

    return {
        "planting": result,
        "message": "Planting started and Day 1 location verified!",
        "exif_gps": {
            "present": exif_lat is not None and exif_lng is not None,
            "lat": exif_lat,
            "lng": exif_lng,
            "distance_metres": exif_dist,
        },
    }


@router.post("/{planting_id}/checkpoint")
async def upload_checkpoint(
    planting_id: int,
    background_tasks: BackgroundTasks,
    day: int = Form(...),
    lat: float | None = Form(None),
    lng: float | None = Form(None),
    user_id: int = Form(...),
    uploaded_by: int | None = Form(None),
    place_name: str = Form(""),
    language: str = Form("en"),
    captured_at: str | None = Form(None),
    is_offline_sync: str = Form("0"),
    photo: UploadFile | None = File(None),
):
    if day not in CHECKPOINT_DAYS:
        raise HTTPException(400, f"Day must be one of {CHECKPOINT_DAYS}")

    uploader_id = uploaded_by if uploaded_by is not None else user_id
    cp_lat, cp_lng = _validate_coords(lat, lng)
    if not photo:
        raise HTTPException(400, "Photo file is required.")

    raw_bytes = await photo.read()
    ext = _validate_photo(raw_bytes, photo.content_type, photo.filename)
    exif_lat, exif_lng = _extract_exif_gps(raw_bytes)
    resolved_place = (place_name or "").strip() or _reverse_geocode_place(cp_lat, cp_lng)
    checkpoint_time = _resolve_captured_at(captured_at)
    ref_dt = _parse_utc_dt(checkpoint_time) if captured_at else datetime.utcnow()

    with get_db() as conn:
        planting = conn.execute(
            "SELECT * FROM plantings WHERE id=?",
            (planting_id,),
        ).fetchone()
        if not planting:
            raise HTTPException(404, "Planting not found")

        is_owner = planting["user_id"] == uploader_id
        is_adopter = False
        if not is_owner:
            adopt_row = conn.execute(
                "SELECT id FROM adoptions WHERE planting_id=? AND adopter_id=? AND status='adopted'",
                (planting_id, uploader_id),
            ).fetchone()
            is_adopter = bool(adopt_row)
        if not is_owner and not is_adopter:
            raise HTTPException(403, "Planting not found or not yours")

        # Enforce Day 15 / Day 30 unlock window using captured_at (honouring demo_offset_days)
        planted = _parse_utc_dt(planting["planted_at"])
        offset = planting["demo_offset_days"] or 0
        effective_elapsed = max(0, (ref_dt - planted).days) + offset
        if day in (15, 30) and effective_elapsed < day:
            days_left = day - effective_elapsed
            raise HTTPException(
                400,
                f"Day {day} checkpoint is locked. It unlocks in {days_left} day(s).",
            )

        existing = conn.execute(
            "SELECT * FROM checkpoints WHERE planting_id=? AND day=?",
            (planting_id, day),
        ).fetchone()
        if existing:
            if is_offline_sync == "1" or (captured_at and _format_iso_utc(existing["uploaded_at"]) == checkpoint_time):
                return {
                    "message": f"Day {day} already uploaded (duplicate ignored).",
                    "duplicate_ignored": True,
                    "status": planting["status"],
                    "location_ok": bool(existing["location_ok"]),
                    "verification_status": existing["verification_status"],
                    "distance_metres": existing["distance_metres"],
                    "place_name": existing["place_name"],
                }
            raise HTTPException(409, f"Day {day} photo already uploaded")

        # Save file
        filename = f"planting_{planting_id}_day{day}{ext}"
        file_path = UPLOAD_PATH / filename
        file_path.write_bytes(raw_bytes)

        # Anchor GPS verification (Haversine against planting anchor location)
        dist_metres = round(
            haversine_metres(planting["lat"], planting["lng"], cp_lat, cp_lng), 1
        )
        loc_ok = True if day == 1 else (dist_metres <= LOCATION_CHECK_METRES)
        if day == 1:
            loc_ok = location_ok(planting["lat"], planting["lng"], cp_lat, cp_lng)
        verification_status = "VERIFIED" if loc_ok else "FLAGGED"

        exif_dist = (
            round(haversine_metres(planting["lat"], planting["lng"], exif_lat, exif_lng), 1)
            if (exif_lat is not None and exif_lng is not None)
            else None
        )

        conn.execute(
            """INSERT INTO checkpoints
               (planting_id, day, photo_path, lat, lng, place_name, distance_metres,
                location_ok, verification_status, exif_lat, exif_lng, exif_distance_metres,
                uploaded_by, captured_at, uploaded_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                planting_id,
                day,
                filename,
                cp_lat,
                cp_lng,
                resolved_place,
                dist_metres,
                int(loc_ok),
                verification_status,
                exif_lat,
                exif_lng,
                exif_dist,
                uploader_id,
                checkpoint_time,
                checkpoint_time,
            ),
        )
        checkpoint_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        sp_row = conn.execute(
            "SELECT name_en FROM species WHERE id=?", (planting["species_id"],)
        ).fetchone()
        species_name = sp_row["name_en"] if sp_row else "Native Sapling"

        # Check all 3 checkpoints: COMPLETED only when all 3 uploaded;
        # if ANY checkpoint is flagged, mark status='flagged' (pending officer review)
        done_count = conn.execute(
            "SELECT COUNT(*) AS n FROM checkpoints WHERE planting_id=?",
            (planting_id,),
        ).fetchone()["n"]
        flagged_count = conn.execute(
            "SELECT COUNT(*) AS n FROM checkpoints WHERE planting_id=? AND location_ok=0",
            (planting_id,),
        ).fetchone()["n"]

        new_status = planting["status"]
        if done_count >= 3:
            new_status = "flagged" if flagged_count > 0 else "completed"
            conn.execute(
                "UPDATE plantings SET status=? WHERE id=?",
                (new_status, planting_id),
            )
            if new_status == "completed":
                _check_and_create_voucher(conn, planting["user_id"])

        notif_map = {
            1:  (15, "Day 15 is coming! Get ready to upload your next photo.",
                     "நாள் 15 வருகிறது! உங்கள் அடுத்த புகைப்படத்தை பதிவேற்ற தயாராகுங்கள்."),
            15: (30, "Almost there! Upload your Day 30 photo to complete.",
                     "கிட்டத்தட்ட முடிந்தது! முடிக்க உங்கள் நாள் 30 புகைப்படத்தை பதிவேற்றவும்."),
        }
        if day in notif_map:
            next_day, msg_en, msg_ta = notif_map[day]
            conn.execute(
                """INSERT INTO notifications
                   (user_id, planting_id, type, message_en, message_ta)
                   VALUES(?,?,?,?,?)""",
                (user_id, planting_id, f"day{next_day}", msg_en, msg_ta),
            )

    background_tasks.add_task(
        process_checkpoint_analysis,
        checkpoint_id,
        planting_id,
        day,
        str(file_path),
        species_name,
        language,
    )

    distance_rounded = int(round(dist_metres))
    verification_message = (
        "Location verified"
        if loc_ok
        else f"This photo was taken {distance_rounded} metres away from your planted tree."
    )
    msg = (
        f"Day {day} photo uploaded! Location verified ({distance_rounded} m from anchor)."
        if loc_ok
        else f"Day {day} photo uploaded. {verification_message}"
    )

    return {
        "message": msg,
        "status": new_status,
        "location_ok": loc_ok,
        "verification_status": verification_status,
        "verification_message": verification_message,
        "distance_metres": dist_metres,
        "place_name": resolved_place,
        "checkpoints_done": done_count,
        "pending_officer_review": done_count >= 3 and flagged_count > 0,
        "exif_gps": {
            "present": exif_lat is not None and exif_lng is not None,
            "lat": exif_lat,
            "lng": exif_lng,
            "distance_metres": exif_dist,
            "ok": (exif_dist <= LOCATION_CHECK_METRES) if exif_dist is not None else None,
        },
    }


def _check_and_create_voucher(conn, user_id: int):
    """Auto-create a voucher if the user has reached a new slab."""
    count = conn.execute(
        "SELECT COUNT(*) AS n FROM plantings WHERE user_id=? AND status='completed'",
        (user_id,),
    ).fetchone()["n"]

    slabs = conn.execute(
        "SELECT id, trees_needed FROM reward_slabs ORDER BY trees_needed DESC"
    ).fetchall()
    for slab in slabs:
        if count >= slab["trees_needed"]:
            existing = conn.execute(
                "SELECT id FROM vouchers WHERE user_id=? AND slab_id=?",
                (user_id, slab["id"]),
            ).fetchone()
            if not existing:
                code = "MV-" + "".join(
                    random.choices(string.ascii_uppercase + string.digits, k=8)
                )
                conn.execute(
                    "INSERT INTO vouchers(user_id, slab_id, voucher_code) VALUES(?,?,?)",
                    (user_id, slab["id"], code),
                )
            break


@router.get("/user/{user_id}")
def get_user_plantings(user_id: int):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT p.*, s.name_en as species_name, s.name_ta as species_name_ta,
                      s.co2_kg_per_year, d.name as district_name
               FROM plantings p
               JOIN species s ON s.id = p.species_id
               JOIN districts d ON d.id = p.district_id
               WHERE p.user_id=?
               ORDER BY REPLACE(p.planted_at, 'T', ' ') DESC, p.id DESC""",
            (user_id,),
        ).fetchall()

        total = len(rows)
        result = []
        for idx, row in enumerate(rows):
            result.append(_enrich_planting(dict(row), conn, planting_number=total - idx))
    return result


@router.get("/{planting_id}")
def get_planting(planting_id: int):
    with get_db() as conn:
        row = conn.execute(
            """SELECT p.*, s.name_en as species_name, s.name_ta as species_name_ta,
                      s.co2_kg_per_year, d.name as district_name
               FROM plantings p
               JOIN species s ON s.id = p.species_id
               JOIN districts d ON d.id = p.district_id
               WHERE p.id=?""",
            (planting_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Planting not found")

        user_plantings = conn.execute(
            """SELECT id FROM plantings
               WHERE user_id=?
               ORDER BY REPLACE(planted_at, 'T', ' ') ASC, id ASC""",
            (row["user_id"],),
        ).fetchall()
        num_map = {r["id"]: idx + 1 for idx, r in enumerate(user_plantings)}
        result = _enrich_planting(dict(row), conn, planting_number=num_map.get(row["id"]))
    return result
