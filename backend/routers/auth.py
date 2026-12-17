"""
Green Pledge – Auth router
Simple name + phone login/register (no password, demo-safe).
"""

import uuid
from pathlib import Path
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from config import UPLOAD_DIR
from database import get_db
from gemini_vision import ImageValidationError, validate_uploaded_image

router = APIRouter(prefix="/auth", tags=["auth"])

AVATAR_DIR = Path(UPLOAD_DIR) / "avatars"
AVATAR_DIR.mkdir(parents=True, exist_ok=True)


class RegisterRequest(BaseModel):
    name: str
    phone: str
    district_id: int


class LoginRequest(BaseModel):
    phone: str


def _user_row_to_dict(row) -> dict:
    photo_path = row["photo_path"] if "photo_path" in row.keys() else None
    rel = (photo_path or "").replace("\\", "/").lstrip("/")
    return {
        "id": row["id"],
        "name": row["name"],
        "phone": row["phone"],
        "district_id": row["district_id"],
        "role": row["role"],
        "photo_path": photo_path,
        "photo_url": f"/uploads/{rel}" if rel else None,
        "created_at": row["created_at"],
    }


@router.post("/register")
def register(req: RegisterRequest):
    if not req.name.strip():
        raise HTTPException(400, "Name cannot be empty")
    if not req.phone.strip() or len(req.phone) < 10:
        raise HTTPException(400, "Enter a valid 10-digit phone number")

    with get_db() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE phone=?", (req.phone,)
        ).fetchone()
        if existing:
            raise HTTPException(409, "Phone number already registered. Please login.")

        district = conn.execute(
            "SELECT id FROM districts WHERE id=?", (req.district_id,)
        ).fetchone()
        if not district:
            raise HTTPException(400, "Invalid district selected")

        conn.execute(
            "INSERT INTO users(name, phone, district_id, role) VALUES(?,?,?,'user')",
            (req.name.strip(), req.phone.strip(), req.district_id)
        )
        user = conn.execute(
            "SELECT * FROM users WHERE phone=?", (req.phone,)
        ).fetchone()
    return {"user": _user_row_to_dict(user), "message": "Registration successful!"}


@router.post("/login")
def login(req: LoginRequest):
    if not req.phone.strip():
        raise HTTPException(400, "Phone number required")

    with get_db() as conn:
        user = conn.execute(
            "SELECT * FROM users WHERE phone=?", (req.phone.strip(),)
        ).fetchone()
        if not user:
            raise HTTPException(404, "Phone number not found. Please register first.")
    return {"user": _user_row_to_dict(user), "message": "Login successful!"}


@router.get("/districts")
def list_districts():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, name, name_ta FROM districts ORDER BY name"
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/profile-photo")
async def upload_profile_photo(
    user_id: int = Form(...),
    photo: UploadFile | None = File(None),
):
    """Upload or change a logged-in user's profile photo (JPG/PNG/WebP, max 5 MB)."""
    if not photo:
        raise HTTPException(400, "Please choose a JPG, PNG, or WebP photo.")

    raw_bytes = await photo.read()
    try:
        _, norm_ext = validate_uploaded_image(raw_bytes, photo.filename, photo.content_type)
    except ImageValidationError as exc:
        raise HTTPException(exc.status_code, exc.message)

    with get_db() as conn:
        user = conn.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if not user:
            raise HTTPException(404, "User not found")

        filename = f"user_{user_id}_{uuid.uuid4().hex[:8]}{norm_ext}"
        rel_path = f"avatars/{filename}"
        (AVATAR_DIR / filename).write_bytes(raw_bytes)

        conn.execute("UPDATE users SET photo_path=? WHERE id=?", (rel_path, user_id))
        updated = conn.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()

    user_dict = _user_row_to_dict(updated)
    return {
        "user": user_dict,
        "photo_url": user_dict["photo_url"],
        "message": "Profile photo updated!",
    }
