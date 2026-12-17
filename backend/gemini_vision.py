"""
Green Pledge – Shared Gemini Vision & Image Validation Helpers
Uses Gemini REST API via httpx so it works reliably across platforms
without native Rust/crypto dependency conflicts.
"""

import base64
import io
import json
import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
import httpx
from PIL import Image, UnidentifiedImageError

import config

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
PIL_FORMAT_TO_MIME = {
    "JPEG": ("image/jpeg", ".jpg"),
    "PNG":  ("image/png",  ".png"),
    "WEBP": ("image/webp", ".webp"),
}

VISION_MODELS = [
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-flash-latest",
    "gemini-3.8-flash",
]


class ImageValidationError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class GeminiVisionError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def get_gemini_api_key() -> str:
    """Read GEMINI_API_KEY freshly from backend/.env or environment, stripped of spaces/quotes."""
    if config.ENV_PATH.exists():
        load_dotenv(dotenv_path=config.ENV_PATH, override=True)
    raw = os.getenv("GEMINI_API_KEY") or config.GEMINI_API_KEY or ""
    return raw.strip().strip('"').strip("'")


def validate_uploaded_image(raw_bytes: bytes, filename: str | None, content_type: str | None) -> tuple[str, str]:
    """
    Validate file size (<= 5 MB), filename/MIME type, and actual Pillow image format.
    Returns (normalized_mime_type, normalized_extension).
    """
    if not raw_bytes:
        raise ImageValidationError("Uploaded image file is empty.", 400)

    if len(raw_bytes) > MAX_IMAGE_BYTES:
        size_mb = len(raw_bytes) / (1024 * 1024)
        raise ImageValidationError(
            f"Image is too large ({size_mb:.1f} MB). Maximum allowed size is 5 MB.",
            413,
        )

    ext = Path(filename or "").suffix.lower()
    mime = (content_type or "").lower().split(";")[0].strip()

    if ext and ext not in ALLOWED_EXTS:
        raise ImageValidationError(
            "Unsupported file type. Please upload a JPG, PNG, or WebP image.",
            400,
        )
    if mime and mime not in ALLOWED_MIMES:
        raise ImageValidationError(
            "Unsupported media type. Only JPG, PNG, and WebP images are allowed.",
            400,
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            img.verify()
    except (UnidentifiedImageError, Exception):
        raise ImageValidationError(
            "The uploaded file is not a valid image. Please upload a valid JPG, PNG, or WebP photo.",
            400,
        )

    if fmt not in PIL_FORMAT_TO_MIME:
        raise ImageValidationError(
            "Unsupported image format. Only JPG, PNG, and WebP images are allowed.",
            400,
        )

    return PIL_FORMAT_TO_MIME[fmt]


def _extract_json(text: str) -> dict[str, Any]:
    """Parse JSON from Gemini response text, tolerating markdown code fences."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start:end + 1])
        raise


def _call_gemini_parts(
    parts: list[dict[str, Any]],
    temperature: float = 0.2,
    json_mode: bool = True,
) -> str:
    """
    Call Gemini generateContent REST API across VISION_MODELS in priority order.
    Logs every non-200 error to the backend terminal and returns the text output.
    """
    api_key = get_gemini_api_key()
    if not api_key:
        raise GeminiVisionError(
            "Gemini API key is not configured. Please set GEMINI_API_KEY in backend/.env and restart the server.",
            503,
        )

    preferred = os.getenv("GEMINI_VISION_MODEL", "").strip()
    models = ([preferred] if preferred else []) + [m for m in VISION_MODELS if m != preferred]

    gen_cfg: dict[str, Any] = {"temperature": temperature}
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": gen_cfg,
    }

    attempted_errors: list[str] = []
    with httpx.Client(timeout=35.0) as client:
        for model_name in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            try:
                resp = client.post(url, params={"key": api_key}, json=payload)
            except httpx.TimeoutException as exc:
                msg = f"{model_name}: request timed out ({exc})"
                print(f"[Gemini ERROR] {msg}", flush=True)
                attempted_errors.append(msg)
                continue
            except httpx.RequestError as exc:
                msg = f"{model_name}: network error ({exc})"
                print(f"[Gemini ERROR] {msg}", flush=True)
                attempted_errors.append(msg)
                continue

            if resp.status_code != 200:
                raw_body = resp.text.strip()
                print(f"[Gemini ERROR] {model_name} -> HTTP {resp.status_code}: {raw_body}", flush=True)
                err_msg = raw_body[:300]
                try:
                    err_msg = resp.json().get("error", {}).get("message", err_msg)
                except Exception:
                    pass
                attempted_errors.append(f"{model_name} (HTTP {resp.status_code}): {err_msg}")
                if resp.status_code in (401, 403):
                    raise GeminiVisionError(" | ".join(attempted_errors), 502)
                continue

            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                msg = f"{model_name}: returned no candidates ({resp.text[:300]})"
                print(f"[Gemini ERROR] {msg}", flush=True)
                attempted_errors.append(msg)
                continue

            text_parts = [
                p.get("text", "")
                for p in (candidates[0].get("content", {}).get("parts") or [])
                if "text" in p
            ]
            raw_text = "\n".join(text_parts).strip()
            if not raw_text:
                msg = f"{model_name}: empty candidate text"
                print(f"[Gemini ERROR] {msg}", flush=True)
                attempted_errors.append(msg)
                continue

            return raw_text

    raise GeminiVisionError(" | ".join(attempted_errors) or "All Gemini models failed.", 502)


def call_gemini_text(prompt: str, temperature: float = 0.4) -> str:
    """Call Gemini REST API for plain text generation using shared fallback models."""
    return _call_gemini_parts([{"text": prompt}], temperature=temperature, json_mode=False)


def _call_gemini_vision(prompt: str, images: list[tuple[bytes, str]]) -> dict[str, Any]:
    """
    Call Gemini generateContent REST API with text prompt and one or more images.
    Parses structured JSON output cleanly.
    """
    parts: list[dict[str, Any]] = [{"text": prompt}]
    for img_bytes, mime_type in images:
        parts.append({
            "inline_data": {
                "mime_type": mime_type,
                "data": base64.b64encode(img_bytes).decode("ascii"),
            }
        })

    raw_text = _call_gemini_parts(parts, temperature=0.2, json_mode=True)
    try:
        return _extract_json(raw_text)
    except Exception as exc:
        msg = f"Gemini returned invalid JSON ({exc}) -> {raw_text[:200]}"
        print(f"[Gemini Vision ERROR] {msg}", flush=True)
        raise GeminiVisionError(msg, 502)


def test_gemini_text(prompt: str = "Say hello") -> dict[str, Any]:
    """Send a simple text prompt to Gemini across configured models and return raw result or raw errors."""
    api_key = get_gemini_api_key()
    if not api_key:
        return {
            "ok": False,
            "error": "GEMINI_API_KEY is empty after loading backend/.env",
            "env_path": str(config.ENV_PATH),
            "env_exists": config.ENV_PATH.exists(),
        }

    errors: list[dict[str, Any]] = []
    with httpx.Client(timeout=25.0) as client:
        for model_name in VISION_MODELS:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            try:
                resp = client.post(
                    url,
                    params={"key": api_key},
                    json={"contents": [{"parts": [{"text": prompt}]}]},
                )
            except Exception as exc:
                print(f"[Gemini Test ERROR] {model_name}: {exc}", flush=True)
                errors.append({"model": model_name, "status": None, "body": str(exc)})
                continue

            if resp.status_code == 200:
                body = resp.json()
                text = ""
                try:
                    text = body["candidates"][0]["content"]["parts"][0]["text"]
                except Exception:
                    pass
                return {"ok": True, "model": model_name, "text": text, "raw": body}

            print(f"[Gemini Test ERROR] {model_name} -> HTTP {resp.status_code}: {resp.text}", flush=True)
            try:
                parsed_err = resp.json()
            except Exception:
                parsed_err = resp.text
            errors.append({"model": model_name, "status": resp.status_code, "body": parsed_err})

    return {"ok": False, "attempts": errors}


def analyze_plant_disease(image_bytes: bytes, mime_type: str, language: str = "en") -> dict[str, Any]:
    """Analyze a plant/leaf photo for diseases and low-cost organic remedies."""
    lang_code = "ta" if language == "ta" else "en"
    lang_instruction = (
        "All text fields (plant_name, problem, cause, treatment_steps, prevention_tips) MUST be in clear Tamil (தமிழ்) only."
        if lang_code == "ta"
        else "All text fields (plant_name, problem, cause, treatment_steps, prevention_tips) MUST be in simple, clear English."
    )

    prompt = f"""You are an expert agricultural botanist and plant pathologist helping farmers and citizens in Tamil Nadu, India.
Examine the attached photo carefully.

First determine if the image clearly shows a plant, sapling, tree, stem, or leaf that can be assessed.
If the photo is NOT a plant, is too blurry/dark, or you cannot tell with reasonable confidence, set "is_plant_clear": false and "health_status": "unclear".

If it IS a plant/leaf/stem that can be assessed, set "is_plant_clear": true and return:
- "plant_name": Recognisable plant/tree name (or "Unknown plant" / "அடையாளம் தெரியாத தாவரம்" if unsure)
- "health_status": Strictly one of "healthy", "minor_issue", or "serious_issue"
- "problem": Likely disease, pest, nutrient deficiency, or "Healthy plant - no visible disease"
- "cause": Brief likely cause (fungal, pest, watering, heat stress, etc.)
- "treatment_steps": Array of 3 to 5 simple, low-cost, organic/local remedies farmers can find easily in Tamil Nadu (e.g., neem oil spray, buttermilk/turmeric spray, pruning infected leaves, compost, proper watering)
- "prevention_tips": Array of 2 to 3 short prevention tips

{lang_instruction}

Return ONLY valid JSON with these exact keys:
{{
  "is_plant_clear": true,
  "plant_name": "string",
  "health_status": "healthy | minor_issue | serious_issue | unclear",
  "problem": "string",
  "cause": "string",
  "treatment_steps": ["string"],
  "prevention_tips": ["string"]
}}"""

    parsed = _call_gemini_vision(prompt, [(image_bytes, mime_type)])
    is_clear = bool(parsed.get("is_plant_clear", True))
    status = str(parsed.get("health_status", "unclear")).lower().strip()
    if status not in ("healthy", "minor_issue", "serious_issue", "unclear"):
        status = "minor_issue" if is_clear else "unclear"
    if not is_clear or status == "unclear":
        status = "unclear"
        is_clear = False

    steps = parsed.get("treatment_steps") or []
    tips = parsed.get("prevention_tips") or []
    if isinstance(steps, str):
        steps = [steps]
    if isinstance(tips, str):
        tips = [tips]

    return {
        "is_plant_clear": is_clear,
        "plant_name": str(parsed.get("plant_name") or "").strip(),
        "health_status": status,
        "problem": str(parsed.get("problem") or "").strip(),
        "cause": str(parsed.get("cause") or "").strip(),
        "treatment_steps": [str(s).strip() for s in steps if str(s).strip()][:6],
        "prevention_tips": [str(t).strip() for t in tips if str(t).strip()][:5],
    }


def analyze_checkpoint_growth(image_bytes: bytes, mime_type: str, day: int, species_name: str) -> dict[str, Any]:
    """Analyze a single checkpoint photo (Day 1 / 15 / 30) and produce bilingual condition + observation."""
    prompt = f"""You are a forestry monitoring AI for Tamil Nadu's Green Pledge tree-planting programme.
Examine this Day {day} checkpoint photo for a planted {species_name} sapling.

Return ONLY valid JSON with these exact keys:
{{
  "health_status": "healthy | minor_issue | serious_issue",
  "growth_score": 0 to 100 integer representing visible vigour, leaf lushness, and establishment for Day {day},
  "condition": "2-4 word English condition (e.g. 'Sapling stable', 'Growing well', 'Needs water / stressed')",
  "condition_ta": "2-4 word Tamil translation of condition",
  "observation": "One concise sentence in English describing visible growth and leaf health.",
  "observation_ta": "One concise sentence in Tamil describing visible growth and leaf health."
}}"""

    parsed = _call_gemini_vision(prompt, [(image_bytes, mime_type)])
    status = str(parsed.get("health_status", "healthy")).lower().strip()
    if status not in ("healthy", "minor_issue", "serious_issue"):
        status = "healthy"

    try:
        score = int(round(float(parsed.get("growth_score", 70))))
    except Exception:
        score = 70
    score = max(0, min(100, score))

    return {
        "health_status": status,
        "growth_score": score,
        "condition": str(parsed.get("condition") or "Sapling monitored").strip(),
        "condition_ta": str(parsed.get("condition_ta") or "கன்று கண்காணிக்கப்படுகிறது").strip(),
        "observation": str(parsed.get("observation") or "Sapling checkpoint photo recorded.").strip(),
        "observation_ta": str(parsed.get("observation_ta") or "கன்று சோதனைப் புகைப்படம் பதிவு செய்யப்பட்டது.").strip(),
    }


def compare_checkpoint_growth(
    images_with_days: list[tuple[int, bytes, str]],
    species_name: str,
    language: str = "en",
) -> dict[str, Any]:
    """Compare 2 or 3 chronological checkpoint photos together via Gemini."""
    lang_code = "ta" if language == "ta" else "en"
    lang_instr = (
        "Write explanation and care_tip in clear Tamil (தமிழ்) only."
        if lang_code == "ta"
        else "Write explanation and care_tip in clear, simple English."
    )
    days_str = ", ".join(f"Day {d}" for d, _, _ in images_with_days)

    prompt = f"""You are a Tamil Nadu forestry specialist comparing chronological photos ({days_str}) of the same {species_name} sapling in chronological order.

Compare leaf density, height/canopy progress, colour, and stress signs across the images.
{lang_instr}

Return ONLY valid JSON with these exact keys:
{{
  "trend": "improved | same | declined",
  "explanation": "2 concise sentences explaining how the plant changed between {days_str}.",
  "care_tip": "1 short practical care tip tailored to what you see in the latest photo."
}}"""

    parsed = _call_gemini_vision(prompt, [(b, m) for _, b, m in images_with_days])
    trend = str(parsed.get("trend", "improved")).lower().strip()
    if trend not in ("improved", "same", "declined"):
        trend = "same"

    return {
        "trend": trend,
        "explanation": str(parsed.get("explanation") or "").strip(),
        "care_tip": str(parsed.get("care_tip") or "").strip(),
    }


def check_same_tree(
    day1_bytes: bytes,
    day1_mime: str,
    new_bytes: bytes,
    new_mime: str,
    language: str = "en",
) -> dict[str, Any]:
    """Compare Day 1 photo and a new Day 15/30 photo to check if they show the same tree in the same place."""
    lang_code = "ta" if language == "ta" else "en"
    lang_instr = (
        "Write reason in 1 concise Tamil sentence."
        if lang_code == "ta"
        else "Write reason in 1 concise English sentence."
    )
    prompt = f"""You are a forestry verification AI comparing Photo 1 (Day 1 planting) and Photo 2 (follow-up checkpoint).
Determine whether both photos show the same tree or sapling in the same planting location.
{lang_instr}

Return ONLY valid JSON with these exact keys:
{{
  "same_tree": "yes | no | unsure",
  "confidence": 0 to 100 integer,
  "reason": "one concise sentence explaining why"
}}"""

    parsed = _call_gemini_vision(prompt, [(day1_bytes, day1_mime), (new_bytes, new_mime)])
    verdict = str(parsed.get("same_tree", "unsure")).lower().strip()
    if verdict not in ("yes", "no", "unsure"):
        verdict = "unsure"
    try:
        conf = int(round(float(parsed.get("confidence", 50))))
    except Exception:
        conf = 50
    conf = max(0, min(100, conf))
    reason = str(parsed.get("reason") or "").strip()
    return {
        "same_tree": verdict,
        "confidence": conf,
        "reason": reason,
    }
