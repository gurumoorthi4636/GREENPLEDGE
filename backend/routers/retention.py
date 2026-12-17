"""
Green Pledge – Planter Retention Predictor router
Trains a scikit-learn LogisticRegression model (one row per user via plain SQL)
to predict planter drop-off risk and send warm bilingual Gemini reminders.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from database import get_db
from gemini_vision import call_gemini_text, get_gemini_api_key

router = APIRouter(prefix="/retention", tags=["retention"])

RETENTION_SQL = """
WITH user_plantings AS (
  SELECT
    u.id AS user_id,
    u.name,
    u.phone,
    u.district_id,
    d.name AS district,
    COUNT(p.id) AS plantings_started,
    SUM(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) AS plantings_completed,
    SUM(
      CASE
        WHEN p.status = 'active'
         AND (JULIANDAY('now') - JULIANDAY(p.planted_at) + COALESCE(p.demo_offset_days, 0)) > 37
        THEN 1 ELSE 0
      END
    ) AS overdue_unfinished
  FROM users u
  LEFT JOIN districts d ON d.id = u.district_id
  LEFT JOIN plantings p ON p.user_id = u.id
  WHERE u.role = 'user'
  GROUP BY u.id
),
user_checkpoints AS (
  SELECT
    p.user_id,
    AVG(
      CASE
        WHEN c.day IN (15, 30) THEN
          MAX(0.0, (JULIANDAY(COALESCE(c.captured_at, c.uploaded_at)) - JULIANDAY(p.planted_at)) - c.day)
        ELSE NULL
      END
    ) AS avg_days_late,
    SUM(CASE WHEN c.location_ok = 0 THEN 1 ELSE 0 END) AS flagged_checkpoints,
    MIN(JULIANDAY('now') - JULIANDAY(COALESCE(c.captured_at, c.uploaded_at))) AS days_since_last_upload
  FROM plantings p
  JOIN checkpoints c ON c.planting_id = p.id
  GROUP BY p.user_id
)
SELECT
  up.user_id,
  up.name,
  up.phone,
  COALESCE(up.district_id, 1) AS district_id,
  COALESCE(up.district, 'Tamil Nadu') AS district,
  COALESCE(up.plantings_started, 0) AS plantings_started,
  COALESCE(up.plantings_completed, 0) AS plantings_completed,
  ROUND(COALESCE(uc.avg_days_late, 0.0), 2) AS avg_days_late,
  COALESCE(uc.flagged_checkpoints, 0) AS flagged_checkpoints,
  ROUND(COALESCE(uc.days_since_last_upload, 60.0), 1) AS days_since_last_upload,
  up.overdue_unfinished,
  CASE
    WHEN up.overdue_unfinished > 0 OR up.plantings_started = 1 THEN 1
    ELSE 0
  END AS dropped_out
FROM user_plantings up
LEFT JOIN user_checkpoints uc ON uc.user_id = up.user_id
ORDER BY up.user_id
"""

_RETENTION_CACHE: dict = {}


def _train_retention_model(force: bool = False) -> dict:
    if _RETENTION_CACHE.get("pipeline") is not None and not force:
        return _RETENTION_CACHE

    import numpy as np
    from sklearn.compose import ColumnTransformer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
    from sklearn.model_selection import train_test_split
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import OneHotEncoder, StandardScaler

    with get_db() as conn:
        rows = conn.execute(RETENTION_SQL).fetchall()

    if len(rows) < 10:
        raise HTTPException(400, "Not enough user records to train retention predictor.")

    data_rows = [dict(r) for r in rows]
    X = np.array(
        [
            [
                float(r["plantings_started"]),
                float(r["plantings_completed"]),
                float(r["avg_days_late"]),
                float(r["flagged_checkpoints"]),
                float(r["days_since_last_upload"]),
                int(r["district_id"]),
            ]
            for r in data_rows
        ],
        dtype=float,
    )
    y = np.array([int(r["dropped_out"]) for r in data_rows], dtype=int)

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), [0, 1, 2, 3, 4]),
            ("cat", OneHotEncoder(handle_unknown="ignore"), [5]),
        ]
    )
    pipeline = Pipeline([
        ("prep", preprocessor),
        ("clf", LogisticRegression(max_iter=500, random_state=42)),
    ])

    stratify_y = y if len(set(y.tolist())) > 1 and min(int(y.sum()), int((1 - y).sum())) >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=stratify_y
    )
    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)

    acc = round(float(accuracy_score(y_test, y_pred)) * 100, 1)
    prec = round(float(precision_score(y_test, y_pred, zero_division=0)) * 100, 1)
    rec = round(float(recall_score(y_test, y_pred, zero_division=0)) * 100, 1)
    f1 = round(float(f1_score(y_test, y_pred, zero_division=0)) * 100, 1)

    coefs = np.abs(pipeline.named_steps["clf"].coef_[0])
    num_coefs = coefs[:5]
    dist_coef = float(coefs[5:].mean()) if len(coefs) > 5 else 0.0

    raw_features = [
        ("plantings_started", "Plantings Started", "தொடங்கிய நடவுகள்", float(num_coefs[0])),
        ("plantings_completed", "Plantings Completed", "முடித்த நடவுகள்", float(num_coefs[1])),
        ("avg_days_late", "Avg Days Late", "சராசரி தாமத நாட்கள்", float(num_coefs[2])),
        ("flagged_checkpoints", "Flagged Checkpoints", "கொடியிடப்பட்ட புகைப்படங்கள்", float(num_coefs[3])),
        ("days_since_last_upload", "Days Since Last Upload", "கடைசி பதிவேற்ற நாட்கள்", float(num_coefs[4])),
        ("district", "District", "மாவட்டம்", dist_coef),
    ]
    total_coef = sum(v for _, _, _, v in raw_features) or 1.0
    feature_importance = sorted(
        [
            {
                "key": k,
                "label_en": en,
                "label_ta": ta,
                "abs_coef": round(val, 4),
                "importance_pct": round(val / total_coef * 100, 1),
            }
            for k, en, ta, val in raw_features
        ],
        key=lambda item: item["abs_coef"],
        reverse=True,
    )

    _RETENTION_CACHE.update({
        "pipeline": pipeline,
        "accuracy_pct": acc,
        "precision_pct": prec,
        "recall_pct": rec,
        "f1_pct": f1,
        "train_rows": len(X_train),
        "test_rows": len(X_test),
        "total_users": len(data_rows),
        "at_risk_count": int(y.sum()),
        "feature_importance": feature_importance,
        "sql": RETENTION_SQL.strip(),
    })
    return _RETENTION_CACHE


def _risk_band(pct: float) -> str:
    if pct >= 70.0:
        return "high"
    if pct >= 40.0:
        return "medium"
    return "low"


@router.get("/risk")
def retention_risk():
    """Return predicted drop-off risk percentage and level per user, highest risk first."""
    import numpy as np

    cache = _train_retention_model()
    pipeline = cache["pipeline"]
    with get_db() as conn:
        rows = [dict(r) for r in conn.execute(RETENTION_SQL).fetchall()]

    if not rows:
        return []

    X = np.array(
        [
            [
                float(r["plantings_started"]),
                float(r["plantings_completed"]),
                float(r["avg_days_late"]),
                float(r["flagged_checkpoints"]),
                float(r["days_since_last_upload"]),
                int(r["district_id"]),
            ]
            for r in rows
        ],
        dtype=float,
    )
    probs = pipeline.predict_proba(X)[:, 1]
    results = []
    for r, prob in zip(rows, probs):
        pct = round(float(prob) * 100, 1)
        results.append({
            "user_id": r["user_id"],
            "name": r["name"],
            "phone": r["phone"],
            "district": r["district"],
            "plantings_started": r["plantings_started"],
            "plantings_completed": r["plantings_completed"],
            "avg_days_late": r["avg_days_late"],
            "flagged_checkpoints": r["flagged_checkpoints"],
            "days_since_last_upload": r["days_since_last_upload"],
            "overdue_unfinished": r["overdue_unfinished"],
            "risk_pct": pct,
            "risk_level": _risk_band(pct),
        })
    results.sort(key=lambda x: (-x["risk_pct"], x["name"]))
    return results


@router.get("/insights")
def retention_insights():
    """Return model evaluation metrics and feature importance for Data Science Insights."""
    cache = _train_retention_model()
    return {
        "model_type": "Logistic Regression (scikit-learn)",
        "accuracy_pct": cache["accuracy_pct"],
        "precision_pct": cache["precision_pct"],
        "recall_pct": cache["recall_pct"],
        "f1_pct": cache["f1_pct"],
        "train_rows": cache["train_rows"],
        "test_rows": cache["test_rows"],
        "total_users": cache["total_users"],
        "at_risk_count": cache["at_risk_count"],
        "feature_importance": cache["feature_importance"],
        "sql": cache["sql"],
    }


class RemindRequest(BaseModel):
    user_id: int | None = None
    all_high_risk: bool = False
    lang: str = "en"


def _generate_warm_reminder(name: str, district: str, lang: str) -> tuple[str, str]:
    """Generate a warm two-sentence reminder in English & Tamil using Gemini with template fallback."""
    fallback_en = (
        f"Hello {name}, your saplings in {district} are counting on you! "
        f"Please check on your tree and upload your next growth photo in Green Pledge today."
    )
    fallback_ta = (
        f"வணக்கம் {name}, {district} மாவட்டத்தில் நீங்கள் நட்ட மரக்கன்று உங்கள் கவனிப்பிற்காகக் காத்திருக்கிறது! "
        f"இன்றே Green Pledge செயலியில் உங்கள் மரத்தின் வளர்ச்சிப் புகைப்படத்தைப் பதிவேற்றுங்கள்."
    )
    if not get_gemini_api_key():
        return fallback_en, fallback_ta

    target_lang = "ta" if lang == "ta" else "en"
    lang_instr = "Write in warm, encouraging Tamil only." if target_lang == "ta" else "Write in warm, encouraging simple English."
    prompt = (
        f"Write a warm, friendly 2-sentence reminder to {name} from {district} district in Tamil Nadu "
        f"encouraging them to water and upload a photo of their planted sapling on Green Pledge. "
        f"{lang_instr} Do not use markdown."
    )
    try:
        text = call_gemini_text(prompt, temperature=0.5).strip()
        if text:
            if target_lang == "ta":
                return fallback_en, text
            return text, fallback_ta
    except Exception as exc:
        print(f"[Retention Reminder Gemini ERROR] {exc}", flush=True)
    return fallback_en, fallback_ta


@router.post("/remind")
def send_retention_reminder(req: RemindRequest):
    """Send a warm 2-sentence retention reminder to one user or all high-risk users."""
    targets: list[dict] = []
    if req.all_high_risk:
        all_risks = retention_risk()
        targets = [u for u in all_risks if u["risk_level"] == "high"]
    elif req.user_id is not None:
        with get_db() as conn:
            u = conn.execute(
                """SELECT u.id AS user_id, u.name, COALESCE(d.name, 'Tamil Nadu') AS district
                   FROM users u
                   LEFT JOIN districts d ON d.id = u.district_id
                   WHERE u.id=?""",
                (req.user_id,),
            ).fetchone()
            if not u:
                raise HTTPException(404, "User not found")
            targets = [dict(u)]
    else:
        raise HTTPException(400, "Specify user_id or all_high_risk=true")

    if not targets:
        return {"sent": 0, "message": "No matching planters to remind."}

    sent = 0
    with get_db() as conn:
        for t in targets:
            msg_en, msg_ta = _generate_warm_reminder(t["name"], t["district"], req.lang)
            conn.execute(
                """INSERT INTO notifications (user_id, planting_id, type, message_en, message_ta)
                   VALUES (?, NULL, 'general', ?, ?)""",
                (t["user_id"], msg_en, msg_ta),
            )
            sent += 1

    return {
        "sent": sent,
        "message": f"Sent {sent} reminder(s).",
    }
