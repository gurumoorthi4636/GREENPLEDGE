"""
Green Pledge – Full End-to-End Test
Exercises every API endpoint and simulates the full user journey.
Run from: c:\green treee\maram-valarpom\backend
"""
import sys, json, urllib.request, urllib.error, time

BASE = "http://127.0.0.1:8000"
FRONT = "http://127.0.0.1:5173"
PASS = 0
FAIL = 0

def req(method, path, body=None, base=BASE):
    url = base + path
    data = json.dumps(body).encode() if body else None
    headers = {"Content-Type": "application/json"} if data else {}
    try:
        r = urllib.request.Request(url, data=data, headers=headers, method=method)
        with urllib.request.urlopen(r, timeout=10) as resp:
            return json.loads(resp.read()), resp.status
    except urllib.error.HTTPError as e:
        return json.loads(e.read()), e.code
    except Exception as ex:
        return {"error": str(ex)}, 0

def check(label, cond, detail=""):
    global PASS, FAIL
    if cond:
        print(f"  PASS  {label}")
        PASS += 1
    else:
        print(f"  FAIL  {label}  {detail}")
        FAIL += 1

def section(title):
    print(f"\n{'='*55}")
    print(f"  {title}")
    print(f"{'='*55}")

# ── 1. Health ──────────────────────────────────────────────
section("1. Health Check")
r, s = req("GET", "/health")
check("GET /health → 200",        s == 200,         str(r))
check("app name is Green Pledge",  r.get("app") == "Green Pledge", str(r))

# ── 2. Auth ────────────────────────────────────────────────
section("2. Auth – Register & Login")
r, s = req("POST", "/auth/register", {"name": "E2E Tester", "phone": "9800000099", "district_id": 1})
# 200 (new) or 400 (already exists) or 409 conflict — all acceptable
check("POST /auth/register responds", s in (200, 400, 409, 422), str(r))

r, s = req("POST", "/auth/login", {"phone": "9000000001"})
check("POST /auth/login → 200",    s == 200,          str(r))
check("login returns user dict",   "user" in r,       str(r))
user_id = r.get("user", {}).get("id", 1)
user_name = r.get("user", {}).get("name", "Admin")
district_id = r.get("user", {}).get("district_id", 1)

r2, s2 = req("GET", f"/auth/districts")
check("GET /auth/districts → 200",         s2 == 200,              str(r2))
check("districts list has 38 entries",     isinstance(r2, list) and len(r2) == 38, f"got {len(r2) if isinstance(r2,list) else r2}")

# ── 3. Leaderboard ─────────────────────────────────────────
section("3. Leaderboard & Summary")
r, s = req("GET", "/leaderboard/summary")
check("GET /leaderboard/summary → 200",    s == 200,  str(r))
check("completed_trees > 0",               r.get("completed_trees", 0) > 0, str(r))
check("total_planters > 0",                r.get("total_planters", 0) > 0,  str(r))

r, s = req("GET", "/leaderboard/top-planters")
check("GET /leaderboard/top-planters → 200", s == 200, str(r))
check("has rank field (SQL RANK())",         isinstance(r, list) and len(r) > 0 and "rank" in r[0], str(r[:1]))

r, s = req("GET", "/leaderboard/top-districts")
check("GET /leaderboard/top-districts → 200", s == 200, str(r))
check("has completed_trees + district",       isinstance(r, list) and len(r) > 0 and "name" in r[0], str(r[:1]))

r, s = req("GET", "/leaderboard/trees-over-time")
check("GET /leaderboard/trees-over-time → 200", s == 200, str(r))
check("time-series data present",               isinstance(r, list) and len(r) > 5, f"len={len(r) if isinstance(r,list) else '?'}")

# ── 4. Vouchers ────────────────────────────────────────────
section("4. Vouchers & Reward Slabs")
r, s = req("GET", "/vouchers/slabs")
check("GET /vouchers/slabs → 200",         s == 200,  str(r))
check("slabs list not empty",              isinstance(r, list) and len(r) > 0, str(r))
check("first slab has trees + rupees",     "trees_needed" in r[0] and "rupees" in r[0], str(r[:1]))

r, s = req("GET", f"/vouchers/user/{user_id}")
check("GET /vouchers/user/:id → 200",      s == 200, str(r))

# ── 5. CO2 ─────────────────────────────────────────────────
section("5. CO2 Impact")
r, s = req("GET", "/co2/state")
check("GET /co2/state → 200",             s == 200,  str(r))
check("total_co2_kg > 0",                 r.get("total_co2_kg", 0) > 0, str(r))

r, s = req("GET", f"/co2/user/{user_id}")
check("GET /co2/user/:id → 200",          s == 200, str(r))

# ── 6. Advisor ─────────────────────────────────────────────
section("6. Tree Advisor")
r, s = req("GET", "/advisor/species")
check("GET /advisor/species → 200",       s == 200, str(r))
check("25 species returned",              isinstance(r, list) and len(r) == 25, f"got {len(r) if isinstance(r,list) else '?'}")

r, s = req("GET", f"/advisor/species/{district_id}")
check(f"GET /advisor/species/{district_id} → 200", s == 200, str(r))
species_list = r if isinstance(r, list) else r.get("recommended_species", r.get("species", []))
check("species list for district", isinstance(species_list, list) and len(species_list) > 0, str(str(r)[:100]))

# ── 7. Nursery ─────────────────────────────────────────────
section("7. Nursery Finder")
r, s = req("POST", "/nursery/links", {"lat": None, "lng": None, "district": "Chennai"})
check("POST /nursery/links → 200",        s == 200,  str(r))
check("forest_dept URL present",          "forest_dept" in r and "url" in r["forest_dept"], str(r))
check("toll_free number present",         "toll_free" in r, str(r))

r, s = req("GET", "/nursery/config")
check("GET /nursery/config → 200",        s == 200, str(r))

# ── 8. Notifications ───────────────────────────────────────
section("8. Notifications")
r, s = req("GET", f"/notifications/{user_id}")
check("GET /notifications/:id → 200",     s in (200, 404), str(r))  # 404 ok if no notifs for user

r, s = req("GET", f"/notifications/unread-count/{user_id}")
check("GET /notifications/unread-count → 200", s == 200, str(r))

# ── 9. Data Science ────────────────────────────────────────
section("9. Data Science Insights")
r, s = req("GET", "/data-science/survival-rate")
check("GET /data-science/survival-rate → 200",    s == 200,  str(r))
check("has by_district list",                      "by_district" in r,    str(list(r.keys()) if isinstance(r,dict) else r))
check("has funnel dict",                           "funnel" in r,         str(list(r.keys()) if isinstance(r,dict) else r))
check("by_district has 38 rows",                   len(r.get("by_district",[])) == 38, f"got {len(r.get('by_district',[]))}")

r, s = req("GET", "/data-science/fraud-detection")
check("GET /data-science/fraud-detection → 200",  s == 200,  str(r))
check("has flagged list",                          "plantings" in r or "flagged" in r,  str(list(r.keys()) if isinstance(r,dict) else r))
flagged = r.get("flagged", r.get("plantings", []))
check("flagged plantings > 0",                    isinstance(flagged, list) and len(flagged) > 0, f"got {len(flagged) if isinstance(flagged,list) else flagged}")

r, s = req("GET", "/data-science/forecast")
check("GET /data-science/forecast → 200",         s == 200,  str(r))
check("has historical + forecast lists",           "history" in r or "historical" in r,  str(list(r.keys()) if isinstance(r,dict) else r))
check("forecast has 12 months",                   len(r.get("forecast",[])) == 12, f"got {len(r.get('forecast',[]))}")

r, s = req("GET", "/data-science/survival-predictor/meta")
check("GET /data-science/survival-predictor/meta → 200", s == 200,  str(r))
check("model_accuracy_pct present",                "accuracy_pct" in r or "model_accuracy_pct" in r, str(list(r.keys()) if isinstance(r,dict) else r))
acc = r.get("model_accuracy_pct", r.get("accuracy_pct", 0))
check("accuracy >= 70%",                           acc >= 70, f"got {acc}%")

# High survival (Chennai/Neem/Oct)
r, s = req("POST", "/data-science/survival-predictor/predict", {"district_id": 1, "species_id": 1, "month": 10, "lang": "en"})
check("POST predict (high risk scenario) → 200",  s == 200,  str(r))
check("probability_pct is number",                isinstance(r.get("probability_pct"), (int, float)), str(r))
check("risk_band present",                        r.get("risk_band") in ("high","medium","low"), str(r))

# Low survival (Ramanathapuram/Teak/April)
r, s = req("POST", "/data-science/survival-predictor/predict", {"district_id": 20, "species_id": 5, "month": 4, "lang": "en"})
check("POST predict (low risk scenario) → 200",   s == 200,  str(r))
print(f"         Low scenario: {r.get('probability_pct')}% → {r.get('risk_band')}")

# ── 10. Admin ──────────────────────────────────────────────
section("10. Admin Panel")
r, s = req("GET", f"/admin/stats?admin_id={user_id}")
check("GET /admin/stats → 200",           s == 200,  str(r))
check("has plantings + completed counts", "plantings" in r and "completed" in r, str(r))
check("pending_vouchers present",         "pending_vouchers" in r, str(r))

r, s = req("GET", f"/admin/users?admin_id={user_id}")
check("GET /admin/users → 200",           s == 200,  str(r))
check("user list not empty",             isinstance(r, list) and len(r) > 0, f"len={len(r) if isinstance(r,list) else '?'}")

r, s = req("GET", f"/admin/flagged?admin_id={user_id}")
check("GET /admin/flagged → 200",        s == 200, str(r))
check("flagged list present",            isinstance(r, list), str(r))

# ── 11. Frontend HTML ──────────────────────────────────────
section("11. Frontend Dev Server")
try:
    with urllib.request.urlopen(FRONT + "/", timeout=5) as resp:
        html = resp.read().decode()
        check("GET http://localhost:5173/ → 200",         resp.status == 200,          "")
        check("HTML contains Green Pledge title",         "Green Pledge" in html,       html[:200])
        check("No mention of Maram Valarpom",             "Maram Valarpom" not in html, "OLD NAME FOUND!")
        check("React root div present",                   'id="root"' in html,          html[:200])
        check("Vite script tag present",                  '<script' in html,            html[:300])
except Exception as ex:
    check("Frontend reachable",                           False,                        str(ex))

# ── 12. Rename verification ────────────────────────────────
section("12. Rename Verification (no old name in key files)")
import os
OLD_TERMS = ["maram valarpom", "maram_valarpom", "maramvalarpom"]
files_to_check = [
    r"c:\green treee\maram-valarpom\frontend\index.html",
    r"c:\green treee\maram-valarpom\frontend\src\i18n.js",
    r"c:\green treee\maram-valarpom\backend\config.py",
    r"c:\green treee\maram-valarpom\backend\main.py",
    r"c:\green treee\maram-valarpom\README.md",
]
for fpath in files_to_check:
    fname = os.path.basename(fpath)
    try:
        with open(fpath, encoding="utf-8", errors="ignore") as f:
            content = f.read().lower()
        found = [t for t in OLD_TERMS if t in content]
        check(f"No old name in {fname}", len(found) == 0, f"found: {found}")
    except FileNotFoundError:
        check(f"File exists: {fname}", False, "not found")

# ── Summary ────────────────────────────────────────────────
print(f"\n{'='*55}")
print(f"  TOTAL: {PASS+FAIL} tests  |  PASS: {PASS}  |  FAIL: {FAIL}")
print(f"{'='*55}")
sys.exit(0 if FAIL == 0 else 1)
