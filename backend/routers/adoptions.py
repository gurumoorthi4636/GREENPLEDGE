"""
Green Pledge – Tree Adoption router
Owners can open an active planting for adoption; another logged-in user can adopt one planting
and upload Day 15 / Day 30 photos, earning a Tree Guardian badge upon clean completion.
"""

from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from database import get_db

router = APIRouter(prefix="/adoptions", tags=["adoptions"])


class OpenAdoptionRequest(BaseModel):
    planting_id: int
    owner_id: int


class CancelAdoptionRequest(BaseModel):
    owner_id: int


class AdoptRequest(BaseModel):
    adopter_id: int


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@router.get("/open")
def list_open_adoptions():
    """List all plantings currently open for adoption with Day 1 photo and details."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              a.id AS adoption_id,
              a.planting_id,
              a.owner_id,
              a.status,
              a.created_at,
              u.name AS owner_name,
              p.planted_at,
              p.lat,
              p.lng,
              p.place_name,
              d.name AS district_name,
              d.name_ta AS district_name_ta,
              s.name_en AS species_name,
              s.name_ta AS species_name_ta,
              s.co2_kg_per_year,
              c1.photo_path AS day1_photo_path
            FROM adoptions a
            JOIN plantings p ON p.id = a.planting_id
            JOIN users u     ON u.id = a.owner_id
            JOIN districts d ON d.id = p.district_id
            JOIN species s   ON s.id = p.species_id
            LEFT JOIN checkpoints c1 ON c1.planting_id = p.id AND c1.day = 1
            WHERE a.status = 'open' AND p.status = 'active'
            ORDER BY a.created_at DESC, a.id DESC
            """
        ).fetchall()

    items = []
    for r in rows:
        item = dict(r)
        rel = (item.get("day1_photo_path") or "").replace("\\", "/").lstrip("/")
        item["day1_photo_url"] = f"/uploads/{rel}" if rel else None
        items.append(item)
    return items


@router.post("/open")
def open_for_adoption(req: OpenAdoptionRequest):
    with get_db() as conn:
        p = conn.execute(
            "SELECT id, user_id, status FROM plantings WHERE id=?",
            (req.planting_id,),
        ).fetchone()
        if not p:
            raise HTTPException(404, "Planting not found")
        if p["user_id"] != req.owner_id:
            raise HTTPException(403, "Only the planting owner can open it for adoption.")
        if p["status"] != "active":
            raise HTTPException(400, "Only active plantings can be opened for adoption.")

        existing = conn.execute(
            "SELECT * FROM adoptions WHERE planting_id=?",
            (req.planting_id,),
        ).fetchone()
        if existing:
            if existing["status"] == "adopted":
                raise HTTPException(409, "This planting has already been adopted.")
            if existing["status"] == "open":
                return {"adoption": dict(existing), "message": "Already open for adoption."}
            conn.execute(
                "UPDATE adoptions SET status='open', adopter_id=NULL, adopted_at=NULL WHERE id=?",
                (existing["id"],),
            )
            row = conn.execute("SELECT * FROM adoptions WHERE id=?", (existing["id"],)).fetchone()
            return {"adoption": dict(row), "message": "Planting opened for adoption."}

        now_str = _utc_now()
        conn.execute(
            "INSERT INTO adoptions (planting_id, owner_id, status, created_at) VALUES (?, ?, 'open', ?)",
            (req.planting_id, req.owner_id, now_str),
        )
        aid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        row = conn.execute("SELECT * FROM adoptions WHERE id=?", (aid,)).fetchone()
    return {"adoption": dict(row), "message": "Planting opened for adoption."}


@router.post("/{adoption_id}/cancel")
def cancel_adoption(adoption_id: int, req: CancelAdoptionRequest):
    with get_db() as conn:
        a = conn.execute("SELECT * FROM adoptions WHERE id=?", (adoption_id,)).fetchone()
        if not a:
            raise HTTPException(404, "Adoption listing not found")
        if a["owner_id"] != req.owner_id:
            raise HTTPException(403, "Only the owner can cancel this adoption listing.")
        if a["status"] != "open":
            raise HTTPException(400, "Cannot cancel an adoption that is already adopted or cancelled.")
        conn.execute("UPDATE adoptions SET status='cancelled' WHERE id=?", (adoption_id,))
        row = conn.execute("SELECT * FROM adoptions WHERE id=?", (adoption_id,)).fetchone()
    return {"adoption": dict(row), "message": "Adoption listing cancelled."}


@router.post("/{adoption_id}/adopt")
def adopt_planting(adoption_id: int, req: AdoptRequest):
    with get_db() as conn:
        adopter = conn.execute("SELECT id, name FROM users WHERE id=?", (req.adopter_id,)).fetchone()
        if not adopter:
            raise HTTPException(404, "Adopter user not found")

        a = conn.execute("SELECT * FROM adoptions WHERE id=?", (adoption_id,)).fetchone()
        if not a:
            raise HTTPException(404, "Adoption listing not found")
        if a["status"] != "open":
            raise HTTPException(409, "This planting is no longer open for adoption.")
        if a["owner_id"] == req.adopter_id:
            raise HTTPException(400, "You cannot adopt your own planting.")

        # A logged-in user can adopt only one active/ongoing planting
        already_adopted = conn.execute(
            """SELECT a.id FROM adoptions a
               JOIN plantings p ON p.id = a.planting_id
               WHERE a.adopter_id=? AND a.status='adopted' AND p.status='active'""",
            (req.adopter_id,),
        ).fetchone()
        if already_adopted:
            raise HTTPException(409, "You have already adopted an active planting.")

        now_str = _utc_now()
        conn.execute(
            "UPDATE adoptions SET adopter_id=?, status='adopted', adopted_at=? WHERE id=?",
            (req.adopter_id, now_str, adoption_id),
        )
        conn.execute(
            """INSERT INTO notifications (user_id, planting_id, type, message_en, message_ta)
               VALUES (?, ?, 'general', ?, ?)""",
            (
                a["owner_id"],
                a["planting_id"],
                f"{adopter['name']} adopted your planting #{a['planting_id']}!",
                f"{adopter['name']} உங்கள் நடவு #{a['planting_id']}-ஐ தத்தெடுத்துள்ளார்!",
            ),
        )
        row = conn.execute("SELECT * FROM adoptions WHERE id=?", (adoption_id,)).fetchone()
    return {"adoption": dict(row), "message": "Tree adopted! You can now upload Day 15 and Day 30 photos."}


@router.get("/my/{user_id}")
def my_adoptions(user_id: int):
    """Return plantings adopted by user_id and their Tree Guardian badges."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              a.id AS adoption_id,
              a.planting_id,
              a.owner_id,
              a.adopter_id,
              a.status AS adoption_status,
              a.adopted_at,
              ou.name AS owner_name,
              p.status AS planting_status,
              p.planted_at,
              p.place_name,
              d.name AS district_name,
              d.name_ta AS district_name_ta,
              s.name_en AS species_name,
              s.name_ta AS species_name_ta,
              s.co2_kg_per_year
            FROM adoptions a
            JOIN plantings p ON p.id = a.planting_id
            JOIN users ou    ON ou.id = a.owner_id
            JOIN districts d ON d.id = p.district_id
            JOIN species s   ON s.id = p.species_id
            WHERE a.adopter_id = ? AND a.status = 'adopted'
            ORDER BY a.adopted_at DESC
            """,
            (user_id,),
        ).fetchall()

    adopted_list = []
    guardian_badges = []
    for r in rows:
        item = dict(r)
        earned_badge = item["planting_status"] == "completed"
        item["tree_guardian_badge"] = earned_badge
        adopted_list.append(item)
        if earned_badge:
            guardian_badges.append({
                "planting_id": item["planting_id"],
                "species_name": item["species_name"],
                "species_name_ta": item["species_name_ta"],
                "district_name": item["district_name"],
                "adopted_at": item["adopted_at"],
            })

    return {
        "adopted_plantings": adopted_list,
        "tree_guardian_count": len(guardian_badges),
        "tree_guardian_badges": guardian_badges,
    }
