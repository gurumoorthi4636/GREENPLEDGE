"""
Green Pledge – Notifications router
In-app notification management + fast-forward demo button.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_db
from datetime import datetime

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/user/{user_id}")
def get_notifications(user_id: int, unread_only: bool = False):
    with get_db() as conn:
        query = """
            SELECT n.*, p.species_id
            FROM notifications n
            LEFT JOIN plantings p ON p.id = n.planting_id
            WHERE n.user_id = ?
        """
        params = [user_id]
        if unread_only:
            query += " AND n.is_read = 0"
        query += " ORDER BY n.created_at DESC LIMIT 50"
        rows = conn.execute(query, params).fetchall()
    return [dict(r) for r in rows]


@router.post("/read/{notification_id}")
def mark_read(notification_id: int):
    with get_db() as conn:
        conn.execute(
            "UPDATE notifications SET is_read=1 WHERE id=?",
            (notification_id,)
        )
    return {"message": "Marked as read"}


@router.post("/read-all/{user_id}")
def mark_all_read(user_id: int):
    with get_db() as conn:
        conn.execute(
            "UPDATE notifications SET is_read=1 WHERE user_id=?",
            (user_id,)
        )
    return {"message": "All notifications marked as read"}


@router.get("/unread-count/{user_id}")
def unread_count(user_id: int):
    with get_db() as conn:
        count = conn.execute(
            "SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND is_read=0",
            (user_id,)
        ).fetchone()["n"]
    return {"count": count}


# ── DEMO: Fast-forward time ────────────────────────────────────────────────

class FastForwardRequest(BaseModel):
    planting_id: int
    days: int   # 15 or 30


@router.post("/demo/fast-forward")
def fast_forward(req: FastForwardRequest):
    """
    Demo panel: advance a planting's effective time by N days.
    Sets demo_offset_days so Day 15/30 checkpoints become available.
    """
    if req.days not in [0, 1, 15, 30]:
        raise HTTPException(400, "Days must be 0, 1, 15, or 30")
    with get_db() as conn:
        planting = conn.execute(
            "SELECT id, user_id FROM plantings WHERE id=?",
            (req.planting_id,)
        ).fetchone()
        if not planting:
            raise HTTPException(404, "Planting not found")

        conn.execute(
            "UPDATE plantings SET demo_offset_days=? WHERE id=?",
            (req.days, req.planting_id)
        )
    return {
        "message": f"Planting {req.planting_id} fast-forwarded to Day {req.days}",
        "demo_offset_days": req.days,
    }


@router.get("/demo/plantings")
def list_all_plantings_for_demo():
    """List all active plantings for the fast-forward demo panel."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT p.id, p.user_id, p.status, p.demo_offset_days,
                   u.name AS user_name,
                   s.name_en AS species_name,
                   d.name AS district
            FROM plantings p
            JOIN users u ON u.id = p.user_id
            JOIN species s ON s.id = p.species_id
            JOIN districts d ON d.id = p.district_id
            WHERE p.status = 'active'
            ORDER BY p.planted_at DESC
            LIMIT 30
            """
        ).fetchall()
    return [dict(r) for r in rows]
