"""
Green Pledge – Officer Dashboard router
District health scores (plain SQL), fraud review decisions, Gemini summaries for red districts,
and one-page PDF weekly report via ReportLab.
"""

import io
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from database import get_db
from gemini_vision import call_gemini_text, get_gemini_api_key

router = APIRouter(prefix="/officer", tags=["officer"])

DISTRICT_HEALTH_SQL = """
WITH dist_plantings AS (
  SELECT
    d.id AS district_id,
    d.name AS district,
    d.name_ta AS district_ta,
    COUNT(p.id) AS total_plantings,
    SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS completed_plantings,
    SUM(
      CASE
        WHEN p.status = 'active'
         AND (JULIANDAY('now') - JULIANDAY(p.planted_at) + COALESCE(p.demo_offset_days, 0)) > 30
        THEN 1 ELSE 0
      END
    ) AS overdue_uploads
  FROM districts d
  LEFT JOIN plantings p ON p.district_id = d.id
  GROUP BY d.id
),
dist_flags AS (
  SELECT
    p.district_id,
    SUM(CASE WHEN c.location_ok = 0 THEN 1 ELSE 0 END) AS flagged_checkpoints
  FROM plantings p
  JOIN checkpoints c ON c.planting_id = p.id
  GROUP BY p.district_id
)
SELECT
  dp.district_id,
  dp.district,
  dp.district_ta,
  dp.total_plantings,
  dp.completed_plantings,
  ROUND(100.0 * dp.completed_plantings / NULLIF(dp.total_plantings, 0), 1) AS survival_pct,
  COALESCE(df.flagged_checkpoints, 0) AS flagged_checkpoints,
  COALESCE(dp.overdue_uploads, 0) AS overdue_uploads,
  MAX(
    0,
    MIN(
      100,
      ROUND(
        COALESCE(100.0 * dp.completed_plantings / NULLIF(dp.total_plantings, 0), 0)
        - COALESCE(df.flagged_checkpoints, 0) * 3.0
        - COALESCE(dp.overdue_uploads, 0) * 2.0,
        1
      )
    )
  ) AS health_score
FROM dist_plantings dp
LEFT JOIN dist_flags df ON df.district_id = dp.district_id
ORDER BY health_score ASC, dp.district ASC
"""

_SUMMARY_CACHE: dict[tuple[int, str], str] = {}


def _require_admin(conn, admin_id: int):
    row = conn.execute("SELECT role FROM users WHERE id=?", (admin_id,)).fetchone()
    if not row or row["role"] != "admin":
        raise HTTPException(403, "Admin access required")


def _district_band(score: float) -> str:
    if score >= 75.0:
        return "green"
    if score >= 50.0:
        return "yellow"
    return "red"


def _red_district_summary(district: dict, lang: str, allow_gemini: bool = True) -> tuple[str, bool]:
    key = (district["district_id"], lang)
    if key in _SUMMARY_CACHE:
        return _SUMMARY_CACHE[key], True

    surv = district.get("survival_pct") or 0
    flags = district.get("flagged_checkpoints") or 0
    overdue = district.get("overdue_uploads") or 0
    name = district["district_ta"] if lang == "ta" else district["district"]

    fallback = (
        f"{name} மாவட்டத்தில் உயிர்வாழ்வு விகிதம் {surv}% ஆகவும் {flags} கொடியிடப்பட்ட புகைப்படங்கள் மற்றும் {overdue} தாமதமான பதிவேற்றங்களும் உள்ளன. "
        f"கள அலுவலர் நேரடி ஆய்வு நடத்தி நடவு பராமரிப்பை உறுதிப்படுத்தவும்."
        if lang == "ta"
        else f"{name} has a {surv}% survival rate with {flags} flagged checkpoints and {overdue} overdue uploads. "
        f"Suggested action: schedule a field verification visit and send watering reminders."
    )

    if not allow_gemini or not get_gemini_api_key():
        _SUMMARY_CACHE[key] = fallback
        return fallback, False

    lang_instr = "Reply in Tamil only." if lang == "ta" else "Reply in simple English."
    prompt = (
        f"In Tamil Nadu's Green Pledge programme, {district['district']} district has "
        f"survival rate {surv}%, {flags} flagged checkpoints, and {overdue} overdue uploads "
        f"(health score {district['health_score']}/100). "
        f"Write exactly 2 short lines: line 1 explaining why it is struggling, line 2 giving one practical action for the forest officer. "
        f"{lang_instr} Do not use markdown."
    )
    try:
        text = call_gemini_text(prompt, temperature=0.3).strip()
        if text:
            _SUMMARY_CACHE[key] = text
            return text, True
    except Exception as exc:
        print(f"[Officer Red District Gemini ERROR] {exc}", flush=True)

    _SUMMARY_CACHE[key] = fallback
    return fallback, False


@router.get("/dashboard")
def officer_dashboard(admin_id: int, lang: str = "en"):
    lang_code = "ta" if lang == "ta" else "en"
    with get_db() as conn:
        _require_admin(conn, admin_id)
        dist_rows = [dict(r) for r in conn.execute(DISTRICT_HEALTH_SQL).fetchall()]

        districts = []
        gemini_ok = True
        for d in dist_rows:
            score = float(d["health_score"] or 0.0)
            band = _district_band(score)
            d["band"] = band
            d["survival_pct"] = d["survival_pct"] if d["survival_pct"] is not None else 0.0
            if band == "red":
                summary, ok = _red_district_summary(d, lang_code, allow_gemini=gemini_ok)
                d["gemini_summary"] = summary
                if not ok:
                    gemini_ok = False
            else:
                d["gemini_summary"] = None
            districts.append(d)

        flagged_rows = conn.execute(
            """
            SELECT
              p.id AS planting_id,
              p.status,
              p.planted_at,
              u.name AS user_name,
              u.phone,
              s.name_en AS species_name,
              s.name_ta AS species_name_ta,
              d.name AS district_name,
              d.name_ta AS district_name_ta
            FROM plantings p
            JOIN users u ON u.id = p.user_id
            JOIN species s ON s.id = p.species_id
            JOIN districts d ON d.id = p.district_id
            WHERE p.status = 'flagged'
               OR EXISTS (SELECT 1 FROM checkpoints c WHERE c.planting_id = p.id AND c.location_ok = 0)
            ORDER BY p.planted_at DESC
            LIMIT 40
            """
        ).fetchall()

        fraud_list = []
        for f in flagged_rows:
            item = dict(f)
            cps = conn.execute(
                """SELECT c.id, c.day, c.photo_path, c.distance_metres, c.location_ok,
                          ca.same_tree, ca.same_tree_confidence, ca.same_tree_reason
                   FROM checkpoints c
                   LEFT JOIN checkpoint_analyses ca ON ca.checkpoint_id = c.id
                   WHERE c.planting_id=?
                   ORDER BY c.day""",
                (item["planting_id"],),
            ).fetchall()

            reasons = []
            photos = []
            for c in cps:
                cd = dict(c)
                rel = (cd.get("photo_path") or "").replace("\\", "/").lstrip("/")
                cd["photo_url"] = f"/uploads/{rel}" if rel else ""
                photos.append(cd)
                if cd.get("same_tree") == "no" or (
                    cd.get("same_tree") == "unsure" and (cd.get("same_tree_confidence") or 0) < 50
                ):
                    reasons.append(f"Day {cd['day']}: Photo may show a different tree")
                elif not cd.get("location_ok"):
                    dist = round(cd.get("distance_metres") or 0)
                    reasons.append(f"Day {cd['day']}: Location > 50m ({dist}m)")

            latest_review = conn.execute(
                """SELECT decision, note, decided_at
                   FROM officer_reviews
                   WHERE planting_id=?
                   ORDER BY decided_at DESC, id DESC LIMIT 1""",
                (item["planting_id"],),
            ).fetchone()

            item["reasons"] = reasons or ["Flagged for officer review"]
            item["photos"] = photos
            item["latest_review"] = dict(latest_review) if latest_review else None
            fraud_list.append(item)

    return {
        "sql": DISTRICT_HEALTH_SQL.strip(),
        "districts": districts,
        "fraud_reviews": fraud_list,
    }


class OfficerReviewRequest(BaseModel):
    admin_id: int
    planting_id: int
    decision: str  # 'approve' | 'reject' | 'needs_visit'
    note: str = ""


@router.post("/review")
def save_officer_review(req: OfficerReviewRequest):
    decision = req.decision.strip().lower()
    if decision not in ("approve", "reject", "needs_visit"):
        raise HTTPException(400, "Decision must be approve, reject, or needs_visit")

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with get_db() as conn:
        _require_admin(conn, req.admin_id)
        p = conn.execute("SELECT id, status FROM plantings WHERE id=?", (req.planting_id,)).fetchone()
        if not p:
            raise HTTPException(404, "Planting not found")

        conn.execute(
            "INSERT INTO officer_reviews (planting_id, decision, note, decided_at) VALUES (?, ?, ?, ?)",
            (req.planting_id, decision, req.note.strip(), now_str),
        )
        if decision == "approve":
            done_count = conn.execute(
                "SELECT COUNT(*) FROM checkpoints WHERE planting_id=?", (req.planting_id,)
            ).fetchone()[0]
            new_status = "completed" if done_count >= 3 else "active"
            conn.execute("UPDATE plantings SET status=? WHERE id=?", (new_status, req.planting_id))
            conn.execute("UPDATE checkpoints SET location_ok=1, verification_status='VERIFIED' WHERE planting_id=?", (req.planting_id,))
        elif decision == "reject":
            conn.execute("UPDATE plantings SET status='flagged' WHERE id=?", (req.planting_id,))

    return {
        "message": f"Decision '{decision}' saved for planting #{req.planting_id}.",
        "decision": decision,
        "decided_at": now_str,
    }


@router.get("/weekly-report")
def download_weekly_report(admin_id: int, lang: str = "en"):
    """Generate a one-page PDF weekly report with district scores, top problems, and Gemini summaries."""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    data = officer_dashboard(admin_id=admin_id, lang=lang)
    districts = data["districts"]
    red_districts = [d for d in districts if d["band"] == "red"]
    fraud_reviews = data["fraud_reviews"]

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = height - 45

    c.setFont("Helvetica-Bold", 16)
    c.drawString(40, y, "Green Pledge - Weekly Officer Report")
    y -= 18
    c.setFont("Helvetica", 9)
    c.drawString(40, y, f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}  |  Districts: {len(districts)}  |  Red Districts: {len(red_districts)}")
    y -= 18
    c.line(40, y, width - 40, y)
    y -= 20

    # Top problems summary
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y, "1. Top Problems & Flagged Plantings")
    y -= 15
    c.setFont("Helvetica", 9)
    total_flags = sum(d["flagged_checkpoints"] for d in districts)
    total_overdue = sum(d["overdue_uploads"] for d in districts)
    c.drawString(48, y, f"- Flagged checkpoints across districts: {total_flags}  |  Overdue uploads (>30d): {total_overdue}  |  Pending fraud reviews: {len(fraud_reviews)}")
    y -= 18

    # District health scores (2-column compact table so everything fits on 1 page)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y, "2. District Health Scores (Lowest First)")
    y -= 14
    c.setFont("Helvetica", 8)
    col_x = [44, 305]
    start_y = y
    for idx, d in enumerate(districts[:38]):
        col = 0 if idx < 19 else 1
        row_i = idx if idx < 19 else idx - 19
        cy = start_y - row_i * 12
        line = f"{d['district'][:18]:18s} | Score: {d['health_score']:5.1f} ({d['band'].upper():6s}) | Surv: {d['survival_pct']:4.1f}% | Flg:{d['flagged_checkpoints']:2d} | Ovd:{d['overdue_uploads']:2d}"
        c.drawString(col_x[col], cy, line)

    y = start_y - 19 * 12 - 16
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y, "3. Struggling (Red) District Summaries & Actions")
    y -= 14
    c.setFont("Helvetica", 8)
    if not red_districts:
        c.drawString(48, y, "No red districts this week. All districts are healthy or moderate.")
    else:
        for d in red_districts[:5]:
            if y < 55:
                break
            summary_line = (d.get("gemini_summary") or "").replace("\n", " ")[:115]
            c.setFont("Helvetica-Bold", 8)
            c.drawString(48, y, f"{d['district']} (Score {d['health_score']}):")
            y -= 11
            c.setFont("Helvetica", 8)
            c.drawString(56, y, summary_line)
            y -= 13

    c.showPage()
    c.save()
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="green_pledge_weekly_report.pdf"'},
    )
