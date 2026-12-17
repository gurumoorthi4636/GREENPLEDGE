# Green Pledge

A government-style tree planting, 30-day survival verification, and climate impact platform for **Tamil Nadu**. Built with React + Vite + Tailwind CSS, Python FastAPI, Raw SQLite SQL, scikit-learn, Open-Meteo, and Google Gemini AI.

---

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, Leaflet (OpenStreetMap), Lucide Icons
- **Backend:** Python 3.11, FastAPI, Uvicorn, Pillow
- **Database:** SQLite3 with explicit raw SQL (`backend/schema.sql`, CTEs, `RANK()` window functions)
- **Data Science & ML:** `scikit-learn` Logistic Regression (Tree Survival Predictor + `/model-insights` evaluation & feature importance view), OLS Linear Regression (12-Month Forecast), Haversine GPS Fraud Scoring
- **GenAI & Weather:** Google Gemini API (`GEMINI_API_KEY`) for Tree Advisor chat, Weather Watering Advice, and **GenAI Vision** features (**Plant Doctor** disease detection with organic remedies and **Growth Analysis** Day 1/15/30 health scoring & multi-photo comparison); Open-Meteo API (free, no key needed)

## Key GenAI Vision Features
- **Plant Doctor (`/plant-doctor`, `POST /plant-doctor/analyze`):** Capture or upload a plant photo (JPG/PNG/WebP, max 5 MB) for Gemini Vision health assessment, organic local remedies, prevention tips, and diagnosis history in Tamil & English.
- **Growth Analysis (`/checkpoint/:plantingId`, `GET /growth-analysis/:plantingId`):** Non-blocking background Gemini Vision scoring (0–100) for Day 1, Day 15, and Day 30 checkpoint photos, score progression chart, and multi-photo comparison (`improved` / `same` / `declined`).

---

## Setup & Run

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and add your Gemini API key:
```bash
cp .env.example backend/.env
```
Edit `backend/.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
SECRET_KEY=green-pledge-secret
DATABASE_URL=./green_pledge.db
UPLOAD_DIR=./uploads
```

### 2. Backend (FastAPI + SQLite + Seed Data)
```bash
cd backend
pip install -r requirements.txt
python seed.py
uvicorn main:app --reload --port 8000
```
API docs available at: `http://localhost:8000/docs`

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open in browser: `http://localhost:5173`

---

## Demo Login Shortcuts
- **Admin Officer:** Phone `9000000001` (accesses `/admin` for voucher approval, editable slabs, and Fast-Forward Time demo panel)
- **Officer 2:** Phone `9000000002`
- Or register any new 10-digit phone number!
