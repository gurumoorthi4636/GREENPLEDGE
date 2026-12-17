"""
Green Pledge – Data Science Insights & ML Predictor router
Four DS/ML features, all powered by raw SQL + Python + scikit-learn:

  1. Survival Rate Analysis  – % of plantings reaching Day 30, by district
  2. Fraud Detection         – location drift + duplicate/rapid photo score
  3. Tree Forecast           – linear regression on planting history → 12-month outlook
  4. Tree Survival Predictor – scikit-learn LogisticRegression trained on seed history
                               + Gemini advice when predicted survival is low
"""

import statistics
from datetime import datetime
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_db
from gemini_vision import call_gemini_text, get_gemini_api_key

router = APIRouter(prefix="/data-science", tags=["data-science"])
model_router = APIRouter(prefix="/model", tags=["model"])


# ══════════════════════════════════════════════════════════════════════════════
# 1. SURVIVAL RATE ANALYSIS
# ══════════════════════════════════════════════════════════════════════════════

SURVIVAL_SQL = """
WITH starts AS (
  SELECT
    d.id   AS district_id,
    d.name AS district,
    COUNT(p.id) AS total_started
  FROM plantings p
  JOIN districts d ON d.id = p.district_id
  GROUP BY d.id
),
completions AS (
  SELECT
    d.id   AS district_id,
    COUNT(p.id) AS total_completed
  FROM plantings p
  JOIN districts d ON d.id = p.district_id
  WHERE p.status = 'completed'
  GROUP BY d.id
),
day15_counts AS (
  SELECT
    d.id   AS district_id,
    COUNT(DISTINCT c.planting_id) AS reached_day15
  FROM checkpoints c
  JOIN plantings p ON p.id = c.planting_id
  JOIN districts d ON d.id = p.district_id
  WHERE c.day = 15
  GROUP BY d.id
)
SELECT
  s.district,
  s.total_started,
  COALESCE(c.total_completed, 0)  AS total_completed,
  COALESCE(d15.reached_day15, 0)  AS reached_day15,
  ROUND(
    100.0 * COALESCE(c.total_completed, 0) / NULLIF(s.total_started, 0), 1
  ) AS survival_rate_pct,
  ROUND(
    100.0 * COALESCE(d15.reached_day15, 0) / NULLIF(s.total_started, 0), 1
  ) AS day15_rate_pct
FROM starts s
LEFT JOIN completions c    ON c.district_id  = s.district_id
LEFT JOIN day15_counts d15 ON d15.district_id = s.district_id
WHERE s.total_started > 0
ORDER BY survival_rate_pct DESC
"""


@router.get("/survival-rate")
def survival_rate():
    with get_db() as conn:
        rows = conn.execute(SURVIVAL_SQL).fetchall()
        overall = conn.execute(
            """
            SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
              ROUND(
                100.0 * SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END)
                / NULLIF(COUNT(*), 0), 1
              ) AS overall_rate
            FROM plantings
            """
        ).fetchone()
        funnel = conn.execute(
            """
            SELECT
              COUNT(DISTINCT p.id) AS started,
              COUNT(DISTINCT CASE WHEN c1.day IS NOT NULL THEN p.id END) AS reached_day1,
              COUNT(DISTINCT CASE WHEN c15.day IS NOT NULL THEN p.id END) AS reached_day15,
              COUNT(DISTINCT CASE WHEN c30.day IS NOT NULL THEN p.id END) AS reached_day30
            FROM plantings p
            LEFT JOIN checkpoints c1  ON c1.planting_id=p.id  AND c1.day=1
            LEFT JOIN checkpoints c15 ON c15.planting_id=p.id AND c15.day=15
            LEFT JOIN checkpoints c30 ON c30.planting_id=p.id AND c30.day=30
            """
        ).fetchone()

    return {
        "sql":         SURVIVAL_SQL.strip(),
        "by_district": [dict(r) for r in rows],
        "overall":     dict(overall),
        "funnel":      dict(funnel),
    }


# ══════════════════════════════════════════════════════════════════════════════
# 2. FRAUD DETECTION
# ══════════════════════════════════════════════════════════════════════════════

FRAUD_SQL = """
WITH checkpoint_flags AS (
  SELECT
    planting_id,
    COUNT(*)                                          AS total_checkpoints,
    SUM(CASE WHEN location_ok = 0 THEN 1 ELSE 0 END)  AS location_violations,
    SUM(
      CASE WHEN EXISTS (
        SELECT 1 FROM checkpoints c2
        WHERE c2.planting_id = checkpoints.planting_id
          AND c2.id != checkpoints.id
          AND ABS(
            JULIANDAY(c2.uploaded_at) - JULIANDAY(checkpoints.uploaded_at)
          ) * 86400 < 60
      ) THEN 1 ELSE 0 END
    ) AS rapid_uploads
  FROM checkpoints
  GROUP BY planting_id
)
SELECT
  p.id              AS planting_id,
  u.name            AS user_name,
  u.phone,
  d.name            AS district,
  s.name_en         AS species,
  p.status,
  p.planted_at,
  COALESCE(cf.total_checkpoints, 0)   AS checkpoints_done,
  COALESCE(cf.location_violations, 0) AS location_violations,
  COALESCE(cf.rapid_uploads, 0)       AS rapid_uploads,
  MIN(100,
    COALESCE(cf.location_violations, 0) * 40 +
    COALESCE(cf.rapid_uploads, 0)       * 30
  ) AS fraud_score
FROM plantings p
JOIN users u     ON u.id = p.user_id
JOIN species s   ON s.id = p.species_id
JOIN districts d ON d.id = p.district_id
LEFT JOIN checkpoint_flags cf ON cf.planting_id = p.id
WHERE u.name != 'Demo Officer'
ORDER BY fraud_score DESC, p.planted_at DESC
LIMIT 100
"""


def _fraud_label(score: int) -> str:
    if score >= 70:
        return "high"
    if score >= 40:
        return "medium"
    if score >= 1:
        return "low"
    return "clean"


@router.get("/fraud-detection")
def fraud_detection(min_score: int = 0):
    with get_db() as conn:
        rows = conn.execute(FRAUD_SQL).fetchall()

    results = []
    score_dist = {"clean": 0, "low": 0, "medium": 0, "high": 0}
    for r in rows:
        d = dict(r)
        d["risk_level"] = _fraud_label(d["fraud_score"])
        score_dist[d["risk_level"]] += 1
        if d["fraud_score"] >= min_score:
            results.append(d)

    return {
        "sql":                FRAUD_SQL.strip(),
        "plantings":          results,
        "score_distribution": score_dist,
        "total_flagged":      score_dist["medium"] + score_dist["high"],
        "explanation": {
            "location_violation": "Photo taken >50 m from original planting site (+40 pts)",
            "rapid_upload":       "Two checkpoints uploaded within 60 seconds (+30 pts each)",
        },
    }


# ══════════════════════════════════════════════════════════════════════════════
# 3. TREE FORECAST (12-Month OLS Linear Regression)
# ══════════════════════════════════════════════════════════════════════════════

FORECAST_SQL = """
SELECT
  STRFTIME('%Y-%m', planted_at) AS month,
  COUNT(*) AS trees_completed
FROM plantings
WHERE status = 'completed'
  AND planted_at >= DATE('now', '-18 months')
  AND STRFTIME('%Y-%m', planted_at) < STRFTIME('%Y-%m', 'now', '-1 month')
GROUP BY STRFTIME('%Y-%m', planted_at)
ORDER BY month
"""


def _linear_regression(x: list[float], y: list[float]):
    n = len(x)
    if n < 2:
        return 0.0, (y[0] if y else 0.0), 0.0
    x_mean = statistics.mean(x)
    y_mean = statistics.mean(y)
    ss_xy = sum((xi - x_mean) * (yi - y_mean) for xi, yi in zip(x, y))
    ss_xx = sum((xi - x_mean) ** 2 for xi in x)
    if ss_xx == 0:
        return 0.0, y_mean, 0.0
    slope = ss_xy / ss_xx
    intercept = y_mean - slope * x_mean
    y_pred = [slope * xi + intercept for xi in x]
    ss_res = sum((yi - yp) ** 2 for yi, yp in zip(y, y_pred))
    ss_tot = sum((yi - y_mean) ** 2 for yi in y)
    r_sq = 1 - ss_res / ss_tot if ss_tot > 0 else 0.0
    return slope, intercept, round(r_sq, 4)


def _month_offset(base_month: str, offset: int) -> str:
    year, month = int(base_month[:4]), int(base_month[5:7])
    month += offset
    while month > 12:
        month -= 12
        year += 1
    return f"{year}-{month:02d}"


@router.get("/forecast")
def tree_forecast():
    with get_db() as conn:
        rows = conn.execute(FORECAST_SQL).fetchall()
        total_now = conn.execute(
            "SELECT COUNT(*) AS n FROM plantings WHERE status='completed'"
        ).fetchone()["n"]

    history = [dict(r) for r in rows]
    if len(history) < 2:
        return {
            "sql":        FORECAST_SQL.strip(),
            "history":    history,
            "forecast":   [],
            "regression": {"slope": 0, "intercept": 0, "r_squared": 0},
        }

    months = list(range(len(history)))
    counts = [h["trees_completed"] for h in history]
    slope, intercept, r_sq = _linear_regression(months, counts)

    last_month = history[-1]["month"]
    last_x     = len(history) - 1

    forecast = []
    cum = total_now
    for i in range(1, 13):
        predicted = max(0, round(slope * (last_x + i) + intercept))
        cum += predicted
        forecast.append({
            "month":             _month_offset(last_month, i),
            "predicted_monthly": predicted,
            "cumulative_total":  cum,
        })

    return {
        "sql":        FORECAST_SQL.strip(),
        "history":    history,
        "forecast":   forecast,
        "regression": {
            "slope":     round(slope, 2),
            "intercept": round(intercept, 2),
            "r_squared": r_sq,
            "interpretation": (
                f"Monthly completions change by {slope:+.1f} trees/month (R²={r_sq:.3f})."
            ),
        },
        "summary": {
            "current_total":     total_now,
            "projected_12m_new": sum(f["predicted_monthly"] for f in forecast),
            "projected_total":   forecast[-1]["cumulative_total"] if forecast else total_now,
        },
    }


# ══════════════════════════════════════════════════════════════════════════════
# 4. TREE SURVIVAL PREDICTOR (scikit-learn Logistic Regression + Gemini)
# ══════════════════════════════════════════════════════════════════════════════

_MODEL_CACHE: dict = {}


def _train_survival_model(force: bool = False):
    """Train scikit-learn LogisticRegression on plantings >= 30 days old."""
    if _MODEL_CACHE.get("pipeline") is not None and not force:
        return _MODEL_CACHE

    import numpy as np
    from sklearn.compose import ColumnTransformer
    from sklearn.preprocessing import OneHotEncoder
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import Pipeline
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import (
        accuracy_score,
        precision_score,
        recall_score,
        f1_score,
        confusion_matrix,
    )

    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              p.district_id,
              p.species_id,
              CAST(STRFTIME('%m', p.planted_at) AS INTEGER) AS month,
              CASE WHEN sds.id IS NOT NULL THEN 1 ELSE 0 END AS is_suitable,
              CASE WHEN CAST(STRFTIME('%m', p.planted_at) AS INTEGER) IN (7,8,9,10,11,12)
                   THEN 1 ELSE 0 END AS is_monsoon,
              CASE WHEN CAST(STRFTIME('%m', p.planted_at) AS INTEGER) IN (3,4,5)
                   THEN 1 ELSE 0 END AS is_summer,
              CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END AS survived
            FROM plantings p
            LEFT JOIN species_district_suitability sds
              ON sds.species_id = p.species_id AND sds.district_id = p.district_id
            WHERE p.planted_at <= DATE('now', '-30 days')
            """
        ).fetchall()

    if len(rows) < 20:
        raise HTTPException(400, "Not enough historical data to train survival model")

    X = [
        [r["district_id"], r["species_id"], r["month"],
         r["is_suitable"], r["is_monsoon"], r["is_summer"]]
        for r in rows
    ]
    y = [r["survived"] for r in rows]

    X_arr = np.array(X, dtype=int)
    y_arr = np.array(y, dtype=int)

    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), [0, 1, 2]),
            ("num", "passthrough", [3, 4, 5]),
        ]
    )
    pipeline = Pipeline([
        ("prep", preprocessor),
        ("clf", LogisticRegression(max_iter=500, random_state=42)),
    ])

    X_train, X_test, y_train, y_test = train_test_split(
        X_arr, y_arr, test_size=0.2, random_state=42, stratify=y_arr
    )
    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)

    acc = round(float(accuracy_score(y_test, y_pred)) * 100, 1)
    prec = round(float(precision_score(y_test, y_pred, zero_division=0)) * 100, 1)
    rec = round(float(recall_score(y_test, y_pred, zero_division=0)) * 100, 1)
    f1 = round(float(f1_score(y_test, y_pred, zero_division=0)) * 100, 1)

    cm = confusion_matrix(y_test, y_pred, labels=[1, 0])
    tp, fn = int(cm[0][0]), int(cm[0][1])
    fp, tn = int(cm[1][0]), int(cm[1][1])

    # Extract absolute logistic regression coefficients per categorical feature
    ohe = pipeline.named_steps["prep"].named_transformers_["cat"]
    coefs = np.abs(pipeline.named_steps["clf"].coef_[0])
    n_dist = len(ohe.categories_[0])
    n_spec = len(ohe.categories_[1])
    n_mon = len(ohe.categories_[2])

    dist_coef = float(coefs[:n_dist].mean()) if n_dist else 0.0
    spec_coef = float(coefs[n_dist:n_dist + n_spec].mean()) if n_spec else 0.0
    mon_coef = float(coefs[n_dist + n_spec:n_dist + n_spec + n_mon].mean()) if n_mon else 0.0
    coef_sum = dist_coef + spec_coef + mon_coef or 1.0

    feature_importance = sorted(
        [
            {
                "key": "district",
                "label_en": "District",
                "label_ta": "மாவட்டம்",
                "abs_coef": round(dist_coef, 4),
                "importance_pct": round(dist_coef / coef_sum * 100, 1),
            },
            {
                "key": "species",
                "label_en": "Tree Species",
                "label_ta": "மர இனம்",
                "abs_coef": round(spec_coef, 4),
                "importance_pct": round(spec_coef / coef_sum * 100, 1),
            },
            {
                "key": "month",
                "label_en": "Planting Month",
                "label_ta": "நடும் மாதம்",
                "abs_coef": round(mon_coef, 4),
                "importance_pct": round(mon_coef / coef_sum * 100, 1),
            },
        ],
        key=lambda item: item["abs_coef"],
        reverse=True,
    )

    _MODEL_CACHE.update({
        "pipeline":        pipeline,
        "accuracy_pct":    acc,
        "precision_pct":   prec,
        "recall_pct":      rec,
        "f1_pct":          f1,
        "confusion_matrix": {
            "survived_pred_survived": tp,
            "survived_pred_died": fn,
            "died_pred_survived": fp,
            "died_pred_died": tn,
        },
        "feature_importance": feature_importance,
        "train_samples":   len(X_train),
        "test_samples":    len(X_test),
        "total_samples":   len(X_arr),
        "survival_rate_in_data": round(float(y_arr.mean()) * 100, 1),
        "features": [
            "district_id (One-Hot Encoded)",
            "species_id (One-Hot Encoded)",
            "planting_month (One-Hot Encoded 1–12)",
            "is_suitable_species (District–Species suitability match)",
            "is_monsoon_month (Jul–Dec Tamil Nadu monsoon window)",
            "is_summer_month (Mar–May peak dry season)",
        ],
    })
    return _MODEL_CACHE


@model_router.get("/insights")
def model_insights():
    """Return evaluation metrics, confusion matrix, and feature importance for the survival model."""
    try:
        cache = _train_survival_model()
        return {
            "model_type": "Logistic Regression (scikit-learn)",
            "accuracy_pct": cache["accuracy_pct"],
            "precision_pct": cache["precision_pct"],
            "recall_pct": cache["recall_pct"],
            "f1_pct": cache["f1_pct"],
            "train_rows": cache["train_samples"],
            "test_rows": cache["test_samples"],
            "total_rows": cache["total_samples"],
            "survival_rate_in_data": cache["survival_rate_in_data"],
            "confusion_matrix": cache["confusion_matrix"],
            "feature_importance": cache["feature_importance"],
            "features": cache["features"],
        }
    except HTTPException:
        raise
    except Exception as exc:
        print(f"[Model Insights ERROR] {exc}", flush=True)
        raise HTTPException(500, f"Could not compute model insights: {exc}")


@router.get("/survival-predictor/meta")
def survival_predictor_meta():
    """Return model accuracy, sample size, and features for Data Science Insights."""
    cache = _train_survival_model()
    return {
        "model_type":            "Logistic Regression (scikit-learn)",
        "accuracy_pct":          cache["accuracy_pct"],
        "train_samples":         cache["train_samples"],
        "test_samples":          cache["test_samples"],
        "total_samples":         cache["total_samples"],
        "survival_rate_in_data": cache["survival_rate_in_data"],
        "features":              cache["features"],
    }


class SurvivalPredictRequest(BaseModel):
    district_id: int
    species_id:  int
    month:       int   # 1..12
    lang:        str = "en"


def _gemini_low_survival_advice(
    district_name: str,
    species_en: str,
    species_ta: str,
    month: int,
    best_species: list[str],
    lang: str,
) -> str:
    month_names = [
        "Jan","Feb","Mar","Apr","May","Jun",
        "Jul","Aug","Sep","Oct","Nov","Dec"
    ]
    month_label = month_names[month - 1]
    rec_text = ", ".join(best_species[:3]) if best_species else "Neem, Palmyra Palm, Pongamia"

    if not get_gemini_api_key():
        if lang == "ta":
            return (
                f"{month_label} மாதத்தில் {district_name} மாவட்டத்தில் {species_ta} நடுவதற்கான "
                f"உயிர்வாழ்வு வாய்ப்பு குறைவாக உள்ளது. அக்டோபர்–டிசம்பர் (வடகிழக்கு பருவமழை) "
                f"மாதங்களில் {rec_text} போன்ற உள்ளூர் மரங்களை நட பரிந்துரைக்கப்படுகிறது."
            )
        return (
            f"Survival chance for {species_en} in {district_name} during {month_label} is low. "
            f"Consider planting native drought-tolerant species like {rec_text}, "
            f"ideally during October–December (Northeast Monsoon)."
        )

    lang_instr = "Reply in Tamil language only." if lang == "ta" else "Reply in simple English."
    prompt = f"""You are a Tamil Nadu forestry advisor for 'Green Pledge'.
A citizen wants to plant {species_en} ({species_ta}) in {district_name} district in {month_label},
but our ML survival model predicts a LOW 30-day survival probability.
Native recommended species for {district_name} include: {rec_text}.
In 2 concise sentences, suggest a better native tree species or a better planting month (like Oct-Dec Northeast Monsoon) for {district_name}.
{lang_instr} Do not use markdown."""
    try:
        return call_gemini_text(prompt, temperature=0.3)
    except Exception as exc:
        print(f"[Survival Predictor Gemini ERROR] {exc}", flush=True)
        return f"Gemini error: {str(exc)}"


@router.post("/survival-predictor/predict")
def predict_survival(req: SurvivalPredictRequest):
    if req.month < 1 or req.month > 12:
        raise HTTPException(400, "Month must be between 1 and 12")

    import numpy as np
    cache = _train_survival_model()
    pipeline = cache["pipeline"]

    with get_db() as conn:
        dist = conn.execute(
            "SELECT id, name, name_ta FROM districts WHERE id=?", (req.district_id,)
        ).fetchone()
        sp = conn.execute(
            "SELECT id, name_en, name_ta FROM species WHERE id=?", (req.species_id,)
        ).fetchone()
        if not dist or not sp:
            raise HTTPException(404, "District or species not found")

        suit = conn.execute(
            "SELECT id FROM species_district_suitability WHERE district_id=? AND species_id=?",
            (req.district_id, req.species_id)
        ).fetchone()
        best_rows = conn.execute(
            """SELECT s.name_en FROM species_district_suitability sds
               JOIN species s ON s.id = sds.species_id
               WHERE sds.district_id=? ORDER BY sds.priority LIMIT 3""",
            (req.district_id,)
        ).fetchall()

    is_suitable = 1 if suit else 0
    is_monsoon  = 1 if req.month in (7, 8, 9, 10, 11, 12) else 0
    is_summer   = 1 if req.month in (3, 4, 5) else 0

    X_in = np.array([[req.district_id, req.species_id, req.month,
                      is_suitable, is_monsoon, is_summer]], dtype=int)
    prob = float(pipeline.predict_proba(X_in)[0][1])
    pct = round(prob * 100, 1)

    if pct >= 70.0:
        band = "high"     # green
    elif pct >= 45.0:
        band = "medium"   # yellow
    else:
        band = "low"      # red

    suggestion = None
    if band == "low":
        best_species = [r["name_en"] for r in best_rows]
        suggestion = _gemini_low_survival_advice(
            dist["name"], sp["name_en"], sp["name_ta"],
            req.month, best_species, req.lang
        )

    return {
        "probability_pct":     pct,
        "risk_band":           band,
        "is_suitable_species": bool(is_suitable),
        "is_monsoon_month":    bool(is_monsoon),
        "is_summer_month":     bool(is_summer),
        "model_accuracy_pct":  cache["accuracy_pct"],
        "gemini_suggestion":   suggestion,
    }


@router.get("/impact-forecast")
def impact_forecast():
    """Estimate expected year-end surviving active trees and CO2 absorption by district."""
    import numpy as np

    cache = _train_survival_model()
    pipeline = cache["pipeline"]

    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
              p.id,
              p.district_id,
              d.name AS district,
              d.name_ta AS district_ta,
              p.species_id,
              s.co2_kg_per_year,
              CAST(STRFTIME('%m', p.planted_at) AS INTEGER) AS month,
              CASE WHEN sds.id IS NOT NULL THEN 1 ELSE 0 END AS is_suitable
            FROM plantings p
            JOIN districts d ON d.id = p.district_id
            JOIN species s   ON s.id = p.species_id
            LEFT JOIN species_district_suitability sds
              ON sds.species_id = p.species_id AND sds.district_id = p.district_id
            WHERE p.status = 'active'
            """
        ).fetchall()

    if not rows:
        return {
            "active_trees": 0,
            "expected_surviving_trees": 0.0,
            "expected_co2_kg": 0.0,
            "by_district": [],
        }

    X = np.array(
        [
            [
                int(r["district_id"]),
                int(r["species_id"]),
                int(r["month"] or 10),
                int(r["is_suitable"]),
                1 if int(r["month"] or 10) in (7, 8, 9, 10, 11, 12) else 0,
                1 if int(r["month"] or 10) in (3, 4, 5) else 0,
            ]
            for r in rows
        ],
        dtype=int,
    )
    probs = pipeline.predict_proba(X)[:, 1]

    by_dist: dict[int, dict] = {}
    total_surv = 0.0
    total_co2 = 0.0
    for r, prob in zip(rows, probs):
        p_val = float(prob)
        co2_val = p_val * float(r["co2_kg_per_year"] or 10.0)
        total_surv += p_val
        total_co2 += co2_val
        did = r["district_id"]
        entry = by_dist.setdefault(
            did,
            {
                "district_id": did,
                "district": r["district"],
                "district_ta": r["district_ta"],
                "active_trees": 0,
                "expected_surviving_trees": 0.0,
                "expected_co2_kg": 0.0,
            },
        )
        entry["active_trees"] += 1
        entry["expected_surviving_trees"] += p_val
        entry["expected_co2_kg"] += co2_val

    dist_list = sorted(
        [
            {
                **v,
                "expected_surviving_trees": round(v["expected_surviving_trees"], 1),
                "expected_co2_kg": round(v["expected_co2_kg"], 1),
            }
            for v in by_dist.values()
        ],
        key=lambda x: x["expected_co2_kg"],
        reverse=True,
    )

    return {
        "active_trees": len(rows),
        "expected_surviving_trees": round(total_surv, 1),
        "expected_co2_kg": round(total_co2, 1),
        "by_district": dist_list,
    }
