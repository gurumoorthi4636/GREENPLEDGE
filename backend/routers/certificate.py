"""
Green Pledge – Certificate router
Generates a PNG certificate using Pillow (PDF via reportlab as fallback).
"""

import io
import os
import textwrap
from pathlib import Path
from datetime import datetime

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from database import get_db

router = APIRouter(prefix="/certificate", tags=["certificate"])

# Font paths – we use a system font; fall back to default if not found
FONT_DIR = Path(__file__).parent.parent / "assets"


def _make_certificate_png(
    name: str,
    tree_count: int,
    co2_kg: float,
    district: str,
    voucher_code: str = "",
    milestone: str = "",
) -> bytes:
    """Generate a 1200×800 certificate PNG with Pillow."""
    from PIL import Image, ImageDraw, ImageFont

    W, H = 1200, 800
    # Green gradient background
    img = Image.new("RGB", (W, H), "#1a5c1a")
    draw = ImageDraw.Draw(img)

    # Decorative border
    for i in range(4):
        draw.rectangle(
            [10 + i * 6, 10 + i * 6, W - 10 - i * 6, H - 10 - i * 6],
            outline="#f4d03f" if i % 2 == 0 else "#ffffff",
            width=2,
        )

    def try_font(size):
        for path in [
            "C:/Windows/Fonts/Georgia.ttf",
            "C:/Windows/Fonts/arial.ttf",
            "C:/Windows/Fonts/calibri.ttf",
        ]:
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
        return ImageFont.load_default()

    font_title   = try_font(52)
    font_sub     = try_font(28)
    font_body    = try_font(34)
    font_small   = try_font(22)
    font_code    = try_font(26)

    gold   = "#f4d03f"
    white  = "#ffffff"
    lgreen = "#a9dfbf"

    # Header
    draw.text((W // 2, 60), "🌳 Green Pledge", font=font_title,
              fill=gold, anchor="mm")
    draw.text((W // 2, 118), "Tamil Nadu Government Tree Planting Programme",
              font=font_small, fill=lgreen, anchor="mm")
    draw.text((W // 2, 148), "தமிழ்நாடு அரசு மரம் நடும் திட்டம்",
              font=font_small, fill=lgreen, anchor="mm")

    # Divider
    draw.line([(60, 175), (W - 60, 175)], fill=gold, width=2)

    # Certificate text
    draw.text((W // 2, 230), "CERTIFICATE OF ACHIEVEMENT",
              font=font_sub, fill=gold, anchor="mm")

    draw.text((W // 2, 290), "This certifies that", font=font_small,
              fill=white, anchor="mm")
    draw.text((W // 2, 340), name, font=font_body, fill=gold, anchor="mm")

    draw.text((W // 2, 395), f"from {district} district has successfully planted",
              font=font_small, fill=white, anchor="mm")

    draw.text((W // 2, 450), f"{tree_count} Trees", font=font_title,
              fill=gold, anchor="mm")

    draw.text((W // 2, 505),
              f"absorbing approximately {co2_kg:.1f} kg of CO₂ per year",
              font=font_small, fill=lgreen, anchor="mm")

    if milestone:
        draw.text((W // 2, 550), milestone, font=font_sub,
                  fill="#f9e79f", anchor="mm")

    # Divider
    draw.line([(60, 585), (W - 60, 585)], fill=gold, width=2)

    # Footer
    date_str = datetime.now().strftime("%d %B %Y")
    draw.text((200, 625), f"Date: {date_str}", font=font_small, fill=white)
    if voucher_code:
        draw.text((W // 2, 650), f"Reward Voucher: {voucher_code}",
                  font=font_code, fill=gold, anchor="mm")
    draw.text((W - 200, 625), "Tamil Nadu Forest Dept.", font=font_small,
              fill=white, anchor="mm")
    draw.text((W // 2, 760), "Issued under the Green Pledge programme  |  1800 599 7634",
              font=font_small, fill=lgreen, anchor="mm")

    # Leaf emoji decorations
    for x, y in [(100, 400), (W - 100, 400), (100, 200), (W - 100, 200)]:
        draw.text((x, y), "🌿", font=try_font(40), fill=white)

    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    buf.seek(0)
    return buf.read()


@router.get("/user/{user_id}")
async def generate_certificate(user_id: int):
    with get_db() as conn:
        user = conn.execute(
            "SELECT u.name, d.name AS district FROM users u JOIN districts d ON d.id=u.district_id WHERE u.id=?",
            (user_id,)
        ).fetchone()
        if not user:
            raise HTTPException(404, "User not found")

        stats = conn.execute(
            """
            SELECT COUNT(p.id) AS tree_count,
                   ROUND(SUM(s.co2_kg_per_year), 1) AS co2_kg
            FROM plantings p JOIN species s ON s.id=p.species_id
            WHERE p.user_id=? AND p.status='completed'
            """,
            (user_id,)
        ).fetchone()

        voucher = conn.execute(
            """SELECT v.voucher_code, rs.trees_needed, rs.rupees
               FROM vouchers v JOIN reward_slabs rs ON rs.id=v.slab_id
               WHERE v.user_id=? AND v.status='approved'
               ORDER BY rs.trees_needed DESC LIMIT 1""",
            (user_id,)
        ).fetchone()

    tree_count = stats["tree_count"] or 0
    co2_kg     = stats["co2_kg"] or 0.0
    voucher_code = voucher["voucher_code"] if voucher else ""
    milestone    = f"🏆 Reward: ₹{voucher['rupees']} for {voucher['trees_needed']} trees" if voucher else ""

    if tree_count == 0:
        raise HTTPException(400, "No completed trees to generate a certificate for yet")

    png_bytes = _make_certificate_png(
        name=user["name"],
        tree_count=tree_count,
        co2_kg=co2_kg,
        district=user["district"],
        voucher_code=voucher_code,
        milestone=milestone,
    )
    return StreamingResponse(
        io.BytesIO(png_bytes),
        media_type="image/png",
        headers={
            "Content-Disposition": f'attachment; filename="certificate_{user_id}.png"'
        }
    )
