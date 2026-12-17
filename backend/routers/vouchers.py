"""
Green Pledge – Vouchers router
Reward slabs, voucher listing, admin approve.
"""

import random, string
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_db

router = APIRouter(prefix="/vouchers", tags=["vouchers"])


def gen_code():
    return "MV-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=8))


@router.get("/slabs")
def list_slabs():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM reward_slabs ORDER BY trees_needed"
        ).fetchall()
    return [dict(r) for r in rows]


@router.put("/slabs/{slab_id}")
def update_slab(slab_id: int, trees_needed: int, rupees: int):
    with get_db() as conn:
        conn.execute(
            "UPDATE reward_slabs SET trees_needed=?, rupees=? WHERE id=?",
            (trees_needed, rupees, slab_id)
        )
    return {"message": "Slab updated"}


@router.get("/user/{user_id}")
def user_voucher_status(user_id: int):
    """
    Returns:
    - completed_count: total completed trees
    - current_slab: highest slab reached
    - next_slab: next slab to reach
    - vouchers: list of issued vouchers
    """
    with get_db() as conn:
        count = conn.execute(
            "SELECT COUNT(*) AS n FROM plantings WHERE user_id=? AND status='completed'",
            (user_id,)
        ).fetchone()["n"]

        slabs = conn.execute(
            "SELECT * FROM reward_slabs ORDER BY trees_needed"
        ).fetchall()
        slabs = [dict(s) for s in slabs]

        current_slab = None
        next_slab    = None
        for slab in slabs:
            if count >= slab["trees_needed"]:
                current_slab = slab
            else:
                if next_slab is None:
                    next_slab = slab

        # Trees needed for next
        trees_to_next = None
        if next_slab:
            trees_to_next = next_slab["trees_needed"] - count

        vouchers = conn.execute(
            """SELECT v.*, rs.trees_needed, rs.rupees
               FROM vouchers v
               JOIN reward_slabs rs ON rs.id = v.slab_id
               WHERE v.user_id=?
               ORDER BY v.created_at DESC""",
            (user_id,)
        ).fetchall()

    return {
        "completed_count": count,
        "current_slab": current_slab,
        "next_slab": next_slab,
        "trees_to_next": trees_to_next,
        "vouchers": [dict(v) for v in vouchers],
    }


@router.post("/claim/{user_id}")
def claim_voucher(user_id: int):
    """Manually claim a voucher for the highest eligible slab."""
    with get_db() as conn:
        count = conn.execute(
            "SELECT COUNT(*) AS n FROM plantings WHERE user_id=? AND status='completed'",
            (user_id,)
        ).fetchone()["n"]

        best_slab = conn.execute(
            "SELECT * FROM reward_slabs WHERE trees_needed<=? ORDER BY trees_needed DESC LIMIT 1",
            (count,)
        ).fetchone()
        if not best_slab:
            raise HTTPException(400, "Plant at least 25 trees to claim a voucher")

        existing = conn.execute(
            "SELECT id FROM vouchers WHERE user_id=? AND slab_id=?",
            (user_id, best_slab["id"])
        ).fetchone()
        if existing:
            raise HTTPException(409, "Voucher already issued for this slab")

        code = gen_code()
        conn.execute(
            "INSERT INTO vouchers(user_id, slab_id, voucher_code) VALUES(?,?,?)",
            (user_id, best_slab["id"], code)
        )
    return {
        "message": "Voucher created!",
        "voucher_code": code,
        "rupees": best_slab["rupees"],
    }


# ── Admin endpoints ────────────────────────────────────────────────────────

@router.get("/admin/pending")
def list_pending_vouchers():
    with get_db() as conn:
        rows = conn.execute(
            """SELECT v.id, v.voucher_code, v.status, v.created_at,
                      u.name AS user_name, u.phone,
                      rs.trees_needed, rs.rupees,
                      d.name AS district
               FROM vouchers v
               JOIN users u ON u.id = v.user_id
               JOIN reward_slabs rs ON rs.id = v.slab_id
               JOIN districts d ON d.id = u.district_id
               WHERE v.status = 'pending'
               ORDER BY v.created_at DESC""",
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/admin/approve/{voucher_id}")
def approve_voucher(voucher_id: int, admin_id: int):
    from datetime import datetime
    with get_db() as conn:
        v = conn.execute(
            "SELECT id, status FROM vouchers WHERE id=?", (voucher_id,)
        ).fetchone()
        if not v:
            raise HTTPException(404, "Voucher not found")
        if v["status"] != "pending":
            raise HTTPException(400, f"Voucher is already {v['status']}")

        admin = conn.execute(
            "SELECT role FROM users WHERE id=?", (admin_id,)
        ).fetchone()
        if not admin or admin["role"] != "admin":
            raise HTTPException(403, "Admin access required")

        conn.execute(
            """UPDATE vouchers
               SET status='approved', approved_at=?, approved_by=?
               WHERE id=?""",
            (datetime.utcnow().isoformat(), admin_id, voucher_id)
        )
    return {"message": "Voucher approved"}
