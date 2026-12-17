"""
Green Pledge – FastAPI Main Application
Assembles all routers, serves uploads, adds CORS.
"""

import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from database import init_db
from config import UPLOAD_DIR
from gemini_vision import test_gemini_text

from routers import (
    auth, plantings, vouchers, leaderboard,
    co2, weather, advisor, notifications,
    certificate, nursery, admin, data_science,
    plant_doctor, growth_analysis,
    retention, adoptions, officer,
)

app = FastAPI(
    title="Green Pledge API",
    description="Tamil Nadu Government Tree Planting Programme",
    version="1.0.0",
)

# ── CORS (allow React dev server and production) ───────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Static file serving for uploaded photos ────────────────────────────────
upload_path = Path(UPLOAD_DIR)
upload_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_path)), name="uploads")

# ── Initialise DB on startup ───────────────────────────────────────────────
@app.on_event("startup")
def on_startup():
    init_db()
    print("[OK] Database initialised")

# ── Health check ───────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "app": "Green Pledge"}


@app.get("/gemini-test")
def gemini_test():
    """Quick connectivity check for Gemini API using text prompt 'Say hello'."""
    return test_gemini_text("Say hello")

# ── Register all routers ───────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(plantings.router)
app.include_router(vouchers.router)
app.include_router(leaderboard.router)
app.include_router(co2.router)
app.include_router(weather.router)
app.include_router(advisor.router)
app.include_router(notifications.router)
app.include_router(certificate.router)
app.include_router(nursery.router)
app.include_router(admin.router)
app.include_router(data_science.router)
app.include_router(data_science.model_router)
app.include_router(plant_doctor.router)
app.include_router(growth_analysis.router)
app.include_router(retention.router)
app.include_router(adoptions.router)
app.include_router(officer.router)

