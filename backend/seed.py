

"""
Green Pledge – Seed Script (v3 – realistic ML signal + DS insights)
Generates 18 months of history so survival analysis, fraud detection,
12-month forecast, and scikit-learn Logistic Regression survival predictor
all have rich, realistic data.
"""

import json
import random
import string
import math
from datetime import datetime, timedelta
from pathlib import Path
from PIL import Image, ImageDraw
from database import init_db, get_db
from config import DEFAULT_REWARD_SLABS, UPLOAD_DIR

DISTRICTS_UNIQUE = [
    ("Ariyalur",         "அரியலூர்"),
    ("Chengalpattu",     "செங்கல்பட்டு"),
    ("Chennai",          "சென்னை"),
    ("Coimbatore",       "கோயம்புத்தூர்"),
    ("Cuddalore",        "கடலூர்"),
    ("Dharmapuri",       "தர்மபுரி"),
    ("Dindigul",         "திண்டுக்கல்"),
    ("Erode",            "ஈரோடு"),
    ("Kallakurichi",     "கள்ளக்குறிச்சி"),
    ("Kancheepuram",     "காஞ்சிபுரம்"),
    ("Karur",            "கரூர்"),
    ("Krishnagiri",      "கிருஷ்ணகிரி"),
    ("Madurai",          "மதுரை"),
    ("Mayiladuthurai",   "மயிலாடுதுறை"),
    ("Nagapattinam",     "நாகப்பட்டினம்"),
    ("Namakkal",         "நாமக்கல்"),
    ("Nilgiris",         "நீலகிரி"),
    ("Perambalur",       "பெரம்பலூர்"),
    ("Pudukkottai",      "புதுக்கோட்டை"),
    ("Ramanathapuram",   "இராமநாதபுரம்"),
    ("Ranipet",          "ராணிப்பேட்டை"),
    ("Salem",            "சேலம்"),
    ("Sivaganga",        "சிவகங்கை"),
    ("Tenkasi",          "தென்காசி"),
    ("Thanjavur",        "தஞ்சாவூர்"),
    ("Theni",            "தேனி"),
    ("Thoothukudi",      "தூத்துக்குடி"),
    ("Tiruchirappalli",  "திருச்சிராப்பள்ளி"),
    ("Tirunelveli",      "திருநெல்வேலி"),
    ("Tirupathur",       "திருப்பத்தூர்"),
    ("Tiruppur",         "திருப்பூர்"),
    ("Tiruvallur",       "திருவள்ளூர்"),
    ("Tiruvannamalai",   "திருவண்ணாமலை"),
    ("Tiruvarur",        "திருவாரூர்"),
    ("Vellore",          "வேலூர்"),
    ("Villupuram",       "விழுப்புரம்"),
    ("Virudhunagar",     "விருதுநகர்"),
    ("Kanyakumari",      "கன்னியாகுமரி"),
]

SPECIES = [
    ("Neem",             "வேம்பு",        22.0, "Hardy drought-tolerant tree, natural pesticide.", "வறட்சி தாங்கும் மரம்."),
    ("Pongamia",         "புங்கை",        18.0, "Nitrogen-fixing, excellent for coastal areas.", "கடலோர பகுதிகளுக்கு சிறந்தது."),
    ("Indian Beech",     "புங்கன்",       16.0, "Fast-growing, good for soil stabilisation.", "வேகமாக வளரும்."),
    ("Palmyra Palm",     "பனை",           12.0, "Tamil Nadu state tree, drought resistant.", "தமிழ்நாட்டு மாநில மரம்."),
    ("Indian Gooseberry","நெல்லி",        14.0, "Vitamin-C rich, medicinal.", "வைட்டமின்-C நிறைந்தது."),
    ("Tamarind",         "புளி",          20.0, "Long-lived shade tree, food source.", "நீண்ட ஆயுள், நிழல் மரம்."),
    ("Indian Rosewood",  "சிஸ்ஸு",       25.0, "High-value timber, good CO2 absorber.", "மதிப்புமிக்க மரம்."),
    ("Teak",             "தேக்கு",        28.0, "Premium timber tree, excellent carbon sequester.", "உயர்தர மரம்."),
    ("Rain Tree",        "தூங்குமூஞ்சி", 32.0, "Wide canopy, excellent shade, rapid growth.", "பரந்த கிளைகள்."),
    ("Banyan",           "ஆலமரம்",       30.0, "Sacred tree, enormous canopy.", "புனித மரம்."),
    ("Peepal",           "அரசமரம்",      26.0, "Sacred, highest oxygen producer.", "புனித மரம்."),
    ("Flame of Forest",  "பலாசு",        15.0, "Vibrant orange flowers, good for wildlife.", "அழகான ஆரஞ்சு மலர்கள்."),
    ("Copper Pod",       "சோகை",         18.0, "Golden flowers, urban-friendly.", "தங்க மலர்கள்."),
    ("Indian Laburnum",  "கொன்றை",       14.0, "Tamil Nadu state flower tree.", "தமிழ்நாட்டு மாநில மலர் மரம்."),
    ("Mango",            "மாமரம்",       20.0, "Fruit tree, great shade.", "பழ மரம்."),
    ("Jackfruit",        "பலாமரம்",      22.0, "Largest fruit, excellent canopy.", "மிகப்பெரிய பழம்."),
    ("Moringa",          "முருங்கை",      8.0,  "Super nutritious, fast growing.", "மிகவும் சத்தான."),
    ("Gulmohar",         "கொடிவேலி",     16.0, "Spectacular red flowers.", "அழகான சிவப்பு மலர்கள்."),
    ("Casuarina",        "சவுக்கு",       12.0, "Coastal protection, fast growing.", "கடலோர பாதுகாப்பு."),
    ("Bamboo",           "மூங்கில்",      35.0, "Fastest CO2 absorber.", "வேகமான CO2 உறிஞ்சல்."),
    ("Sandal Wood",      "சந்தன மரம்",   10.0, "Precious fragrant wood.", "மதிப்புமிக்க மணம்."),
    ("Indian Tulip",     "புவராசு",       14.0, "Coastal species, salt tolerant.", "கடலோர இனம்."),
    ("Silk Cotton",      "இலவமரம்",      18.0, "Sacred, produces kapok fibre.", "புனித மரம்."),
    ("Java Plum",        "நாவல்",        16.0, "Fruit tree, good for diabetics.", "பழ மரம்."),
    ("Indian Elm",       "வீழி",          20.0, "Tough timber, good for agroforestry.", "கடினமான மரம்."),
]

DISTRICT_SPECIES_MAP = {
    "Chennai":          ["Neem","Pongamia","Indian Beech","Palmyra Palm","Copper Pod"],
    "Coimbatore":       ["Teak","Rain Tree","Indian Rosewood","Moringa","Gulmohar"],
    "Madurai":          ["Neem","Tamarind","Peepal","Indian Laburnum","Java Plum"],
    "Salem":            ["Teak","Indian Rosewood","Neem","Sandal Wood","Bamboo"],
    "Tiruchirappalli":  ["Neem","Tamarind","Peepal","Banyan","Indian Gooseberry"],
    "Tirunelveli":      ["Palmyra Palm","Neem","Pongamia","Indian Tulip","Moringa"],
    "Ramanathapuram":   ["Palmyra Palm","Casuarina","Neem","Indian Tulip","Pongamia"],
    "Thoothukudi":      ["Casuarina","Indian Tulip","Neem","Pongamia","Palmyra Palm"],
    "Vellore":          ["Neem","Peepal","Banyan","Indian Gooseberry","Tamarind"],
    "Dharmapuri":       ["Sandal Wood","Neem","Teak","Indian Rosewood","Moringa"],
    "Krishnagiri":      ["Sandal Wood","Teak","Indian Rosewood","Mango","Jackfruit"],
    "Nilgiris":         ["Teak","Rain Tree","Bamboo","Indian Rosewood","Silk Cotton"],
    "Erode":            ["Teak","Rain Tree","Neem","Moringa","Copper Pod"],
    "Thanjavur":        ["Peepal","Banyan","Tamarind","Java Plum","Neem"],
    "Nagapattinam":     ["Casuarina","Indian Tulip","Neem","Pongamia","Palmyra Palm"],
    "Tiruvarur":        ["Casuarina","Neem","Palmyra Palm","Indian Tulip","Peepal"],
    "Mayiladuthurai":   ["Neem","Peepal","Tamarind","Java Plum","Banyan"],
    "Cuddalore":        ["Casuarina","Neem","Indian Tulip","Pongamia","Moringa"],
    "Villupuram":       ["Neem","Peepal","Tamarind","Indian Gooseberry","Moringa"],
    "Kallakurichi":     ["Neem","Teak","Indian Rosewood","Mango","Jackfruit"],
    "Namakkal":         ["Moringa","Neem","Indian Gooseberry","Teak","Gulmohar"],
    "Karur":            ["Neem","Teak","Indian Rosewood","Peepal","Tamarind"],
    "Dindigul":         ["Neem","Sandal Wood","Teak","Indian Rosewood","Moringa"],
    "Theni":            ["Neem","Teak","Sandal Wood","Indian Rosewood","Mango"],
    "Virudhunagar":     ["Neem","Palmyra Palm","Moringa","Indian Gooseberry","Pongamia"],
    "Sivaganga":        ["Neem","Palmyra Palm","Moringa","Pongamia","Tamarind"],
    "Pudukkottai":      ["Neem","Palmyra Palm","Moringa","Pongamia","Indian Tulip"],
    "Ariyalur":         ["Teak","Neem","Indian Rosewood","Bamboo","Mango"],
    "Perambalur":       ["Neem","Teak","Moringa","Indian Gooseberry","Peepal"],
    "Chengalpattu":     ["Neem","Rain Tree","Peepal","Banyan","Gulmohar"],
    "Kancheepuram":     ["Neem","Peepal","Banyan","Rain Tree","Copper Pod"],
    "Tiruvallur":       ["Neem","Rain Tree","Peepal","Banyan","Gulmohar"],
    "Tiruvannamalai":   ["Neem","Peepal","Banyan","Tamarind","Indian Gooseberry"],
    "Ranipet":          ["Neem","Teak","Indian Rosewood","Bamboo","Gulmohar"],
    "Tirupathur":       ["Neem","Teak","Indian Rosewood","Sandal Wood","Mango"],
    "Tiruppur":         ["Teak","Rain Tree","Neem","Moringa","Indian Gooseberry"],
    "Tenkasi":          ["Teak","Rain Tree","Bamboo","Neem","Jackfruit"],
    "Kanyakumari":      ["Jackfruit","Mango","Rain Tree","Teak","Bamboo"],
}

ENGLISH_NAMES = [
    "Arjun","Priya","Karthik","Meena","Suresh","Lakshmi","Murugan","Kavitha",
    "Selvam","Rekha","Dinesh","Shanthi","Ramesh","Malathi","Ganesh","Jothi",
    "Shiva","Sharanya","Balaji","Padma","Kiran","Uma","Vijay","Seema",
    "Ravi","Geetha","Chandra","Aarti","Mohan","Nalini","Kumar","Sreedevi",
    "Ajay","Gayathri","Bharath","Vaishnavi","Hari","Anitha","Chaitanya",
    "Mekhala","Aditya","Sujatha","Deepak","Gomala","Nilesh","Manjula",
    "Sanjay","Indira","Velu","Savithri",
]

DISTRICT_COORDS = {
    "Chennai": (13.0827, 80.2707), "Coimbatore": (11.0168, 76.9558),
    "Madurai": (9.9252, 78.1198), "Salem": (11.6643, 78.1460),
    "Tiruchirappalli": (10.7905, 78.7047), "Tirunelveli": (8.7139, 77.7567),
    "Ramanathapuram": (9.3639, 78.8395), "Thoothukudi": (8.7642, 78.1348),
    "Vellore": (12.9165, 79.1325), "Dharmapuri": (12.1211, 78.1582),
    "Krishnagiri": (12.5186, 78.2137), "Nilgiris": (11.4916, 76.7337),
    "Erode": (11.3410, 77.7172), "Thanjavur": (10.7870, 79.1378),
    "Nagapattinam": (10.7672, 79.8420), "Tiruvarur": (10.7714, 79.6364),
    "Mayiladuthurai": (11.1015, 79.6520), "Cuddalore": (11.7480, 79.7714),
    "Villupuram": (11.9401, 79.4861), "Kallakurichi": (11.7383, 78.9607),
    "Namakkal": (11.2189, 78.1674), "Karur": (10.9601, 78.0766),
    "Dindigul": (10.3673, 77.9803), "Theni": (10.0104, 77.4770),
    "Virudhunagar": (9.5806, 77.9624), "Sivaganga": (9.8481, 78.4800),
    "Pudukkottai": (10.3797, 78.8201), "Ariyalur": (11.1427, 79.0761),
    "Perambalur": (11.2334, 78.8808), "Chengalpattu": (12.6927, 79.9770),
    "Kancheepuram": (12.8342, 79.7036), "Tiruvallur": (13.1443, 79.9078),
    "Tiruvannamalai": (12.2253, 79.0747), "Ranipet": (12.9229, 79.3328),
    "Tirupathur": (12.4967, 78.5565), "Tiruppur": (11.1085, 77.3411),
    "Tenkasi": (8.9602, 77.3152), "Kanyakumari": (8.0883, 77.5385),
}

HARDY_SPECIES = {"Neem", "Palmyra Palm", "Pongamia", "Tamarind", "Casuarina", "Moringa"}


def random_nearby(lat, lng, radius_m=2000):
    dx = random.uniform(-radius_m, radius_m) / 111_111
    dy = random.uniform(-radius_m, radius_m) / (111_111 * math.cos(math.radians(lat)))
    return round(lat + dx, 6), round(lng + dy, 6)


def gen_code():
    return "MV-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=8))


def survival_probability(dist_name: str, sp_name: str, month: int) -> float:
    """Realistic survival probability model used to generate training data."""
    p = 0.50
    suitable_list = DISTRICT_SPECIES_MAP.get(dist_name, [])
    if sp_name in suitable_list:
        p += 0.25
    else:
        p -= 0.15

    if month in (10, 11, 12):      # Northeast monsoon (best in TN)
        p += 0.24
    elif month in (7, 8, 9):       # Southwest monsoon
        p += 0.14
    elif month in (3, 4, 5):       # Peak summer
        p -= 0.28
    elif month in (1, 2, 6):       # Mild
        p += 0.03

    if sp_name in HARDY_SPECIES:
        p += 0.08

    return max(0.08, min(0.95, p))


def seed():
    random.seed(42)
    print("🌱 Initialising schema …")
    init_db()

    with get_db() as conn:
        # Clear existing data if re-seeding cleanly
        existing_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if existing_users > 0:
            print("   Database already has data; skipping re-seed.")
            return

        print("   Seeding 38 districts …")
        for name, name_ta in DISTRICTS_UNIQUE:
            conn.execute(
                "INSERT OR IGNORE INTO districts(name, name_ta) VALUES(?,?)",
                (name, name_ta)
            )
        conn.commit()
        district_id_map = {
            r["name"]: r["id"]
            for r in conn.execute("SELECT id,name FROM districts").fetchall()
        }
        id_to_dist_name = {v: k for k, v in district_id_map.items()}

        print("   Seeding 25 species …")
        for sp in SPECIES:
            conn.execute(
                "INSERT OR IGNORE INTO species(name_en,name_ta,co2_kg_per_year,description_en,description_ta) VALUES(?,?,?,?,?)",
                sp
            )
        conn.commit()
        species_id_map = {
            r["name_en"]: r["id"]
            for r in conn.execute("SELECT id,name_en FROM species").fetchall()
        }
        id_to_sp_name = {v: k for k, v in species_id_map.items()}
        all_species_ids = list(species_id_map.values())

        print("   Seeding species-district suitability …")
        for dist_name, sp_list in DISTRICT_SPECIES_MAP.items():
            dist_id = district_id_map.get(dist_name)
            if not dist_id:
                continue
            for priority, sp_name in enumerate(sp_list, start=1):
                sp_id = species_id_map.get(sp_name)
                if not sp_id:
                    continue
                conn.execute(
                    "INSERT OR IGNORE INTO species_district_suitability(species_id,district_id,priority) VALUES(?,?,?)",
                    (sp_id, dist_id, priority)
                )
        conn.commit()

        for slab in DEFAULT_REWARD_SLABS:
            conn.execute(
                "INSERT OR IGNORE INTO reward_slabs(trees_needed,rupees) VALUES(?,?)",
                (slab["trees_needed"], slab["rupees"])
            )
        conn.commit()

        for name, phone, dist, role in [
            ("Admin Officer", "9000000001", "Chennai", "admin"),
            ("Demo Officer",  "9000000002", "Madurai", "admin"),
        ]:
            conn.execute(
                "INSERT OR IGNORE INTO users(name,phone,district_id,role) VALUES(?,?,?,?)",
                (name, phone, district_id_map.get(dist, 1), role)
            )
        conn.commit()

        print("   Seeding 100 regular users …")
        district_names = list(district_id_map.keys())
        for i in range(100):
            name = ENGLISH_NAMES[i % len(ENGLISH_NAMES)]
            phone = f"9{100000000 + i * 7919 % 899999999}"
            dist = district_names[i % len(district_names)]
            conn.execute(
                "INSERT OR IGNORE INTO users(name,phone,district_id,role) VALUES(?,?,?,'user')",
                (name, phone, district_id_map[dist])
            )
        conn.commit()

        all_users = conn.execute(
            "SELECT id, district_id FROM users WHERE role='user'"
        ).fetchall()
        admin_id = conn.execute(
            "SELECT id FROM users WHERE role='admin' LIMIT 1"
        ).fetchone()["id"]
        slabs = conn.execute(
            "SELECT id,trees_needed FROM reward_slabs ORDER BY trees_needed"
        ).fetchall()

        print("   Seeding 18 months of planting history with realistic survival patterns …")
        now = datetime.utcnow()
        planting_rows = []

        monthly_targets = (
            [random.randint(18, 28) for _ in range(6)] +
            [random.randint(32, 48) for _ in range(6)] +
            [random.randint(52, 78) for _ in range(6)]
        )

        for month_idx, target in enumerate(monthly_targets):
            month_start = now - timedelta(days=(18 - month_idx) * 30)
            month_end   = month_start + timedelta(days=30)
            is_past     = month_end < now

            for _ in range(target):
                user = random.choice(all_users)
                uid  = user["id"]
                did  = user["district_id"]
                dist_name = id_to_dist_name[did]

                # Mix of suitable (65%) and random (35%) species so ML learns suitability
                if random.random() < 0.65 and dist_name in DISTRICT_SPECIES_MAP:
                    sp_name = random.choice(DISTRICT_SPECIES_MAP[dist_name])
                    sp_id = species_id_map[sp_name]
                else:
                    sp_id = random.choice(all_species_ids)
                    sp_name = id_to_sp_name[sp_id]

                plant_day = month_start + timedelta(
                    seconds=random.randint(0, int((month_end - month_start).total_seconds()))
                )

                base = DISTRICT_COORDS.get(dist_name, (11.0, 78.0))
                lat, lng = random_nearby(base[0], base[1], 3000)

                days_since = (now - plant_day).days
                surv_prob = survival_probability(dist_name, sp_name, plant_day.month)

                if days_since >= 30 and is_past:
                    if random.random() < surv_prob:
                        outcome = "completed"
                    else:
                        outcome = "flagged" if random.random() < 0.3 else "active"
                elif days_since >= 15:
                    outcome = "completed" if random.random() < (surv_prob * 0.45) else "active"
                else:
                    outcome = "active"

                conn.execute(
                    """INSERT INTO plantings
                       (user_id,species_id,district_id,lat,lng,status,planted_at)
                       VALUES(?,?,?,?,?,?,?)""",
                    (uid, sp_id, did, lat, lng, outcome, plant_day.isoformat())
                )
                pid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
                planting_rows.append((uid, pid, outcome, plant_day, lat, lng))

        conn.commit()
        print(f"   Created {len(planting_rows)} plantings across 18 months")

        print("   Seeding checkpoints …")
        for uid, pid, status, plant_day, plat, plng in planting_rows:
            days_since = (now - plant_day).days
            if status == "completed":
                is_fraud = random.random() < 0.06
                for day in [1, 15, 30]:
                    if is_fraud and day in [15, 30]:
                        clat, clng = random_nearby(plat, plng, random.randint(75, 450))
                        loc_ok = 0
                    else:
                        clat, clng = random_nearby(plat, plng, 20)
                        loc_ok = 1
                    upload_time = plant_day + timedelta(days=day - 1) + timedelta(hours=random.randint(8, 18))
                    conn.execute(
                        """INSERT OR IGNORE INTO checkpoints
                           (planting_id,day,photo_path,lat,lng,location_ok,uploaded_at)
                           VALUES(?,?,?,?,?,?,?)""",
                        (pid, day, f"seed/photo_{pid}_day{day}.jpg",
                         clat, clng, loc_ok, upload_time.isoformat())
                    )
            elif status == "active" and days_since >= 1:
                clat, clng = random_nearby(plat, plng, 20)
                upload_time = plant_day + timedelta(hours=random.randint(1, 10))
                conn.execute(
                    """INSERT OR IGNORE INTO checkpoints
                       (planting_id,day,photo_path,lat,lng,location_ok,uploaded_at)
                       VALUES(?,?,?,?,?,1,?)""",
                    (pid, 1, f"seed/photo_{pid}_day1.jpg", clat, clng, upload_time.isoformat())
                )
                if days_since >= 15 and random.random() < 0.6:
                    clat, clng = random_nearby(plat, plng, 25)
                    upload_time = plant_day + timedelta(days=14, hours=random.randint(8, 18))
                    conn.execute(
                        """INSERT OR IGNORE INTO checkpoints
                           (planting_id,day,photo_path,lat,lng,location_ok,uploaded_at)
                           VALUES(?,?,?,?,?,1,?)""",
                        (pid, 15, f"seed/photo_{pid}_day15.jpg", clat, clng, upload_time.isoformat())
                    )
            elif status == "flagged":
                for day in [1, 15, 30]:
                    loc_ok = 0 if day == 30 else 1
                    clat, clng = (
                        random_nearby(plat, plng, 200) if day == 30
                        else random_nearby(plat, plng, 20)
                    )
                    upload_time = plant_day + timedelta(days=day - 1) + timedelta(hours=10)
                    conn.execute(
                        """INSERT OR IGNORE INTO checkpoints
                           (planting_id,day,photo_path,lat,lng,location_ok,uploaded_at)
                           VALUES(?,?,?,?,?,?,?)""",
                        (pid, day, f"seed/photo_{pid}_day{day}.jpg",
                         clat, clng, loc_ok, upload_time.isoformat())
                    )

        # Inject 5 rapid-upload fraud cases
        completed_pids = [p[1] for p in planting_rows if p[2] == "completed"]
        for pid in random.sample(completed_pids, min(5, len(completed_pids))):
            ts = (now - timedelta(days=10)).isoformat()
            for day in [15, 30]:
                conn.execute(
                    "UPDATE checkpoints SET uploaded_at=? WHERE planting_id=? AND day=?",
                    (ts, pid, day)
                )
        conn.commit()

        # Give top 5 users 26-55 completed trees so vouchers & leaderboard look alive
        print("   Boosting top 5 planters for realistic vouchers …")
        for idx, user in enumerate(all_users[:5]):
            uid = user["id"]
            did = user["district_id"]
            dist_name = id_to_dist_name[did]
            base = DISTRICT_COORDS.get(dist_name, (11.0, 78.0))
            target_extra = 28 + idx * 8  # 28, 36, 44, 52, 60
            for _ in range(target_extra):
                sp_id = random.choice(all_species_ids)
                plant_day = now - timedelta(days=random.randint(35, 360))
                lat, lng = random_nearby(base[0], base[1], 3000)
                conn.execute(
                    """INSERT INTO plantings
                       (user_id,species_id,district_id,lat,lng,status,planted_at)
                       VALUES(?,?,?,?,?,'completed',?)""",
                    (uid, sp_id, did, lat, lng, plant_day.isoformat())
                )
                pid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
                for day in [1, 15, 30]:
                    clat, clng = random_nearby(lat, lng, 15)
                    conn.execute(
                        """INSERT OR IGNORE INTO checkpoints
                           (planting_id,day,photo_path,lat,lng,location_ok,uploaded_at)
                           VALUES(?,?,?,?,?,1,?)""",
                        (pid, day, f"seed/photo_{pid}_day{day}.jpg",
                         clat, clng, (plant_day + timedelta(days=day - 1)).isoformat())
                    )
        conn.commit()

        # Give top users extra completed trees so vouchers are populated nicely
        print("   Seeding vouchers …")
        for user in all_users:
            uid = user["id"]
            count = conn.execute(
                "SELECT COUNT(*) AS n FROM plantings WHERE user_id=? AND status='completed'",
                (uid,)
            ).fetchone()["n"]
            best_slab = None
            for slab in slabs:
                if count >= slab["trees_needed"]:
                    best_slab = slab
            if best_slab:
                existing = conn.execute(
                    "SELECT id FROM vouchers WHERE user_id=? AND slab_id=?",
                    (uid, best_slab["id"])
                ).fetchone()
                if not existing:
                    code = gen_code()
                    status = random.choice(["pending", "approved"])
                    approved_at = now.isoformat() if status == "approved" else None
                    approved_by = admin_id if status == "approved" else None
                    conn.execute(
                        "INSERT INTO vouchers(user_id,slab_id,voucher_code,status,approved_at,approved_by) VALUES(?,?,?,?,?,?)",
                        (uid, best_slab["id"], code, status, approved_at, approved_by)
                    )
        conn.commit()

        print("   Seeding notifications …")
        for uid, pid, status, _, _, _ in planting_rows[:80]:
            msg_en = f"Reminder: Please upload your photo for planting #{pid}"
            msg_ta = f"நினைவூட்டல்: நடவு #{pid} க்கான புகைப்படத்தை பதிவேற்றவும்"
            conn.execute(
                "INSERT INTO notifications(user_id,planting_id,type,message_en,message_ta) VALUES(?,?,'day1',?,?)",
                (uid, pid, msg_en, msg_ta)
            )
        conn.commit()

        # ── Seed realistic images + Growth Analysis + Plant Doctor demo records ──
        print("   Seeding Growth Analysis & Plant Doctor demo data …")
        seed_img_dir = Path(UPLOAD_DIR) / "seed"
        seed_img_dir.mkdir(parents=True, exist_ok=True)

        def make_sapling_img(rel_path: str, stage: int = 1, spot_color=None):
            out = Path(UPLOAD_DIR) / rel_path
            out.parent.mkdir(parents=True, exist_ok=True)
            img = Image.new("RGB", (360, 270), (235, 246, 238))
            draw = ImageDraw.Draw(img)
            # Soil base
            draw.rectangle([0, 210, 360, 270], fill=(120, 82, 54))
            draw.rectangle([0, 205, 360, 214], fill=(92, 138, 72))
            # Stem grows across Day 1 -> 15 -> 30
            top_y = {1: 145, 15: 105, 30: 65}.get(stage, 110)
            stem_w = {1: 4, 15: 6, 30: 8}.get(stage, 5)
            draw.line([(180, 210), (180, top_y)], fill=(78, 108, 52), width=stem_w)
            # Leaves
            leaf_pairs = {1: 1, 15: 3, 30: 5}.get(stage, 2)
            for idx in range(leaf_pairs):
                y = 205 - int((205 - top_y) * (idx + 1) / (leaf_pairs + 0.3))
                w = 22 + stage // 2
                h = 13 + stage // 4
                draw.ellipse([180 - w - 4, y - h // 2, 180 - 2, y + h // 2], fill=(34, 139, 72))
                draw.ellipse([180 + 2, y - h // 2, 180 + w + 4, y + h // 2], fill=(46, 160, 86))
            # Top crown leaf
            draw.ellipse([166, top_y - 24, 194, top_y + 4], fill=(22, 128, 61))
            if spot_color:
                draw.ellipse([195, top_y + 18, 213, top_y + 32], fill=spot_color)
                draw.ellipse([152, top_y + 30, 166, top_y + 42], fill=spot_color)
            img.save(out, format="JPEG", quality=88)

        # Ensure demo officers (id 1 & 2) have rich plantings with Growth Analysis
        demo_officers = conn.execute(
            "SELECT id, district_id FROM users WHERE phone IN ('9000000001','9000000002') ORDER BY id"
        ).fetchall()
        neem_id = species_id_map.get("Neem (Vembu)", all_species_ids[0])
        pongamia_id = species_id_map.get("Indian Beech (Pungai)", all_species_ids[1])

        demo_planting_specs = [
            # (days_ago, status, sp_id, uploaded_days, scores)
            (42, "completed", neem_id, [1, 15, 30], [
                (1,  "healthy",     61, "Sapling stable",  "கன்று நிலையாக உள்ளது",
                 "Young neem sapling firmly rooted with fresh green shoots.",
                 "புதிய பச்சைத் தளிர்களுடன் வேப்பங்கன்று உறுதியாக வேரூன்றியுள்ளது."),
                (15, "healthy",     76, "Growing well",    "நன்றாக வளர்கிறது",
                 "Stem height and leaf canopy expanded noticeably since Day 1.",
                 "நாள் 1-ஐ விட தண்டு உயரமும் இலைகளும் குறிப்பிடத்தக்க அளவு வளர்ந்துள்ளன."),
                (30, "healthy",     91, "Thriving tree",   "செழிப்பாக வளர்ந்துள்ளது",
                 "Strong woody stem and dense healthy green foliage at Day 30.",
                 "நாள் 30-ல் வலுவான தண்டும் அடர்த்தியான பச்சை இலைகளும் காணப்படுகின்றன."),
            ]),
            (18, "active", pongamia_id, [1, 15], [
                (1,  "healthy",     58, "Newly planted",   "புதிதாக நடப்பட்டது",
                 "Sapling upright in moist soil pit with intact early leaves.",
                 "ஈரப்பதமான மண்ணில் கன்று நேராகவும் ஆரோக்கியமான இலைகளுடனும் உள்ளது."),
                (15, "minor_issue", 66, "Mild leaf heat",  "லேசான வெயில் பாதிப்பு",
                 "New buds emerging; slight edge dryness on two lower leaves.",
                 "புதிய மொட்டுகள் வருகின்றன; கீழ் இலைகளின் ஓரங்களில் லேசான வறட்சி உள்ளது."),
            ]),
        ]

        seeded_comp_en_3 = (
            "improved",
            "The neem sapling showed steady vertical growth and dense new foliage from Day 1 to Day 30, raising the growth score from 61 to 91.",
            "Continue deep watering twice a week and keep mulch around the root basin to retain soil moisture.",
        )
        seeded_comp_ta_3 = (
            "improved",
            "நாள் 1 முதல் நாள் 30 வரை வேப்பங்கன்று சீரான உயர வளர்ச்சியும் அடர்த்தியான புதிய இலைகளையும் காட்டியுள்ளது (மதிப்பெண் 61 முதல் 91 வரை உயர்ந்துள்ளது).",
            "வாரத்திற்கு இருமுறை ஆழமாக நீர் ஊற்றி, வேர்ப்பகுதியில் மூடாக்கு போட்டு ஈரப்பதத்தைத் தக்கவைக்கவும்.",
        )
        seeded_comp_en_2 = (
            "improved",
            "The sapling established stronger roots and sprouted fresh upper shoots between Day 1 and Day 15, despite mild afternoon heat stress on lower leaves.",
            "Water slowly early in the morning and add dry leaf mulch around the base to reduce midday heat stress.",
        )
        seeded_comp_ta_2 = (
            "improved",
            "நாள் 1 முதல் நாள் 15 வரை கன்று வலுவாக வேரூன்றி புதிய மேல் தளிர்களை விட்டுள்ளது; கீழ் இலைகளில் லேசான வெயில் அழுத்தம் மட்டும் காணப்படுகிறது.",
            "அதிகாலையில் மெதுவாக நீர் ஊற்றி, அடிப்பகுதியில் காய்ந்த இலை மூடாக்கு இடவும்.",
        )

        for officer in demo_officers:
            oid = officer["id"]
            odid = officer["district_id"]
            odist_name = id_to_dist_name.get(odid, "Chennai")
            base = DISTRICT_COORDS.get(odist_name, (13.08, 80.27))
            for days_ago, p_status, sp_id, days_list, analyses in demo_planting_specs:
                p_time = now - timedelta(days=days_ago)
                plat, plng = random_nearby(base[0], base[1], 1200)
                conn.execute(
                    """INSERT INTO plantings
                       (user_id,species_id,district_id,lat,lng,status,planted_at)
                       VALUES(?,?,?,?,?,?,?)""",
                    (oid, sp_id, odid, plat, plng, p_status, p_time.isoformat())
                )
                pid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
                for day, hstat, gscore, cond_en, cond_ta, obs_en, obs_ta in analyses:
                    rel = f"seed/photo_{pid}_day{day}.jpg"
                    make_sapling_img(rel, stage=day, spot_color=(198, 150, 52) if hstat == "minor_issue" else None)
                    clat, clng = random_nearby(plat, plng, 15)
                    conn.execute(
                        """INSERT INTO checkpoints
                           (planting_id,day,photo_path,lat,lng,location_ok,uploaded_at)
                           VALUES(?,?,?,?,?,1,?)""",
                        (pid, day, rel, clat, clng, (p_time + timedelta(days=day - 1)).isoformat())
                    )
                    cp_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
                    conn.execute(
                        """INSERT INTO checkpoint_analyses
                           (checkpoint_id,health_status,growth_score,condition,condition_ta,observation,observation_ta)
                           VALUES(?,?,?,?,?,?,?)""",
                        (cp_id, hstat, gscore, cond_en, cond_ta, obs_en, obs_ta)
                    )
                if len(analyses) >= 3:
                    for lang_c, comp in [("en", seeded_comp_en_3), ("ta", seeded_comp_ta_3)]:
                        conn.execute(
                            """INSERT OR IGNORE INTO growth_comparisons
                               (planting_id,checkpoint_count,language,trend,explanation,care_tip)
                               VALUES(?,?,?,?,?,?)""",
                            (pid, len(analyses), lang_c, comp[0], comp[1], comp[2])
                        )
                elif len(analyses) == 2:
                    for lang_c, comp in [("en", seeded_comp_en_2), ("ta", seeded_comp_ta_2)]:
                        conn.execute(
                            """INSERT OR IGNORE INTO growth_comparisons
                               (planting_id,checkpoint_count,language,trend,explanation,care_tip)
                               VALUES(?,?,?,?,?,?)""",
                            (pid, len(analyses), lang_c, comp[0], comp[1], comp[2])
                        )

        # Also add checkpoint images + Growth Analysis to 10 existing user plantings
        sample_pids = conn.execute(
            "SELECT id, status FROM plantings WHERE user_id > 2 ORDER BY planted_at DESC LIMIT 10"
        ).fetchall()
        for sp_row in sample_pids:
            pid = sp_row["id"]
            cps = conn.execute(
                "SELECT id, day, photo_path FROM checkpoints WHERE planting_id=? ORDER BY day",
                (pid,)
            ).fetchall()
            for cp in cps:
                if cp["photo_path"]:
                    make_sapling_img(cp["photo_path"], stage=cp["day"])
                score = {1: 60, 15: 75, 30: 88}.get(cp["day"], 70)
                cond_en, cond_ta = {
                    1:  ("Sapling stable", "கன்று நிலையாக உள்ளது"),
                    15: ("Growing well",   "நன்றாக வளர்கிறது"),
                    30: ("Thriving tree",  "செழிப்பாக வளர்ந்துள்ளது"),
                }.get(cp["day"], ("Monitored", "கண்காணிக்கப்படுகிறது"))
                obs_en = f"Day {cp['day']} sapling foliage looks healthy with steady stem growth."
                obs_ta = f"நாள் {cp['day']} கன்றின் இலைகள் ஆரோக்கியமாகவும் தண்டு சீராகவும் வளர்ந்துள்ளது."
                conn.execute(
                    """INSERT OR IGNORE INTO checkpoint_analyses
                       (checkpoint_id,health_status,growth_score,condition,condition_ta,observation,observation_ta)
                       VALUES(?,?,?,?,?,?,?)""",
                    (cp["id"], "healthy", score, cond_en, cond_ta, obs_en, obs_ta)
                )
            if len(cps) >= 2:
                comp_en = seeded_comp_en_3 if len(cps) >= 3 else seeded_comp_en_2
                comp_ta = seeded_comp_ta_3 if len(cps) >= 3 else seeded_comp_ta_2
                for lang_c, comp in [("en", comp_en), ("ta", comp_ta)]:
                    conn.execute(
                        """INSERT OR IGNORE INTO growth_comparisons
                           (planting_id,checkpoint_count,language,trend,explanation,care_tip)
                           VALUES(?,?,?,?,?,?)""",
                        (pid, len(cps), lang_c, comp[0], comp[1], comp[2])
                    )

        # Seed Plant Doctor diagnosis history (EN & TA, all 3 health levels)
        demo_uid = demo_officers[0]["id"] if demo_officers else 1
        admin_first_pid = conn.execute(
            "SELECT id FROM plantings WHERE user_id=? ORDER BY id LIMIT 1", (demo_uid,)
        ).fetchone()
        demo_pid = admin_first_pid["id"] if admin_first_pid else None

        seed_diagnoses = [
            (
                demo_uid, demo_pid, "seed/diag_1.jpg", 30, None,
                "Neem (Vembu)", "healthy",
                "Healthy plant - no visible disease",
                "Balanced soil moisture and good sunlight exposure.",
                [
                    "Continue regular morning watering twice per week.",
                    "Keep dry leaf mulch around the base to protect roots.",
                ],
                [
                    "Inspect undersides of leaves weekly for early pests.",
                    "Avoid waterlogging around the trunk.",
                ],
                "en", 2,
            ),
            (
                demo_uid, demo_pid, "seed/diag_2.jpg", 15, (186, 134, 42),
                "Indian Beech (Pungai)", "minor_issue",
                "Early Cercospora Leaf Spot",
                "Warm humidity and splashing water onto lower leaves.",
                [
                    "Remove and discard heavily spotted lower leaves away from the pit.",
                    "Spray diluted neem oil solution (5 ml per litre of water with mild soap) on leaves in the evening.",
                    "Spray sour buttermilk diluted 1:10 with water once a week as an organic antifungal.",
                ],
                [
                    "Water directly at the soil basin rather than overhead on leaves.",
                    "Maintain clean airflow around the young sapling.",
                ],
                "en", 5,
            ),
            (
                demo_uid, None, "seed/diag_3.jpg", 15, (145, 72, 42),
                "Guava (Koyya)", "serious_issue",
                "Root Rot & Stem Wilt Stress",
                "Excess standing water in heavy clay soil causing fungal root decay.",
                [
                    "Stop watering immediately until the top 5 cm of soil dries.",
                    "Gently loosen compacted soil around the basin for aeration and dig a small drainage channel.",
                    "Apply Trichoderma viride mixed with well-rotted farmyard compost near the root zone.",
                ],
                [
                    "Ensure every planting pit drains rainwater within 2 hours.",
                    "Add coarse sand and organic compost when preparing clay soil pits.",
                ],
                "en", 9,
            ),
            (
                demo_uid, None, "seed/diag_4.jpg", 15, (205, 165, 55),
                "வேம்பு (Neem)", "minor_issue",
                "அசுவினி பூச்சி மற்றும் இலை சுருட்டல் (Aphid curl)",
                "புதிய தளிர்களில் சாறு உறிஞ்சும் பூச்சிகளின் தாக்கம்.",
                [
                    "பாதிக்கப்பட்ட நுனி இலைகளை சுத்தமான நீரால் மெதுவாகக் கழுவவும்.",
                    "1 லிட்டர் தண்ணீரில் 5 மிலி வேப்பெண்ணெய் மற்றும் சிறிது காதி சோப்பு கலந்து மாலையில் தெளிக்கவும்.",
                    "மண்ணில் மண்புழு உரம் சேர்த்து தாவர எதிர்ப்பு சக்தியை அதிகரிக்கவும்.",
                ],
                [
                    "இயற்கை எதிரியான பொறிவண்டுகளை (ladybugs) தோட்டத்தில் பாதுகாக்கவும்.",
                    "வாரம் ஒருமுறை இலைகளின் அடிப்பகுதியை ஆய்வு செய்யவும்.",
                ],
                "ta", 12,
            ),
            (
                demo_uid, None, "seed/diag_5.jpg", 30, None,
                "நாவல் (Jamun)", "healthy",
                "ஆரோக்கியமான கன்று - நோய் அறிகுறி இல்லை",
                "சீரான நீர்ப்பாசனம் மற்றும் போதுமான சூரிய ஒளி.",
                [
                    "தற்போதுள்ள வாரம் இருமுறை நீர்ப்பாசனத்தைத் தொடரவும்.",
                    "தண்டு சுற்றி 1 அடி அகலத்திற்கு காய்ந்த இலை மூடாக்கு இடவும்.",
                ],
                [
                    "வெயில் காலத்தில் மாலை நேரத்தில் மட்டும் நீர் ஊற்றவும்.",
                ],
                "ta", 16,
            ),
        ]

        for idx, (uid, pid, rel, stage, spot, pname, hstat, prob, cause, steps, tips, dlang, days_back) in enumerate(seed_diagnoses):
            make_sapling_img(rel, stage=stage, spot_color=spot)
            conn.execute(
                """INSERT INTO plant_diagnoses
                   (user_id,planting_id,image_path,plant_name,health_status,
                    problem,cause,treatment_json,prevention_json,language,created_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    uid, pid, rel, pname, hstat, prob, cause,
                    json.dumps(steps, ensure_ascii=False),
                    json.dumps(tips, ensure_ascii=False),
                    dlang,
                    (now - timedelta(days=days_back)).isoformat(),
                )
            )
        conn.commit()

        # Placeholder avatars for sample top users + open adoptions for demo
        avatar_dir = Path(UPLOAD_DIR) / "avatars"
        avatar_dir.mkdir(parents=True, exist_ok=True)
        top_avatar_users = conn.execute(
            """SELECT u.id, u.name, COUNT(p.id) AS trees
               FROM users u
               JOIN plantings p ON p.user_id = u.id AND p.status='completed'
               GROUP BY u.id
               ORDER BY trees DESC, u.name ASC
               LIMIT 8"""
        ).fetchall()
        av_colors = ["#15803d", "#0f766e", "#047857", "#166534", "#0d9488", "#059669", "#14532d", "#0284c7"]
        for a_idx, au in enumerate(top_avatar_users):
            if a_idx in (2, 5):
                continue
            rel_av = f"avatars/user_{au['id']}.png"
            out_av = Path(UPLOAD_DIR) / rel_av
            if not out_av.exists():
                av_img = Image.new("RGB", (128, 128), av_colors[a_idx % len(av_colors)])
                av_draw = ImageDraw.Draw(av_img)
                initials = "".join(part[0].upper() for part in au["name"].split()[:2]) or "U"
                av_draw.text((64, 64), initials, fill="#ffffff", anchor="mm")
                av_img.save(out_av, format="PNG")
            conn.execute("UPDATE users SET photo_path=? WHERE id=?", (rel_av, au["id"]))

        open_cands = conn.execute(
            """SELECT p.id, p.user_id FROM plantings p
               JOIN checkpoints c1 ON c1.planting_id=p.id AND c1.day=1
               WHERE p.status='active'
               ORDER BY p.planted_at DESC LIMIT 5"""
        ).fetchall()
        for oc in open_cands:
            conn.execute(
                "INSERT OR IGNORE INTO adoptions (planting_id, owner_id, status) VALUES (?, ?, 'open')",
                (oc["id"], oc["user_id"]),
            )
        conn.commit()

        totals = {
            "users":       conn.execute("SELECT COUNT(*) FROM users").fetchone()[0],
            "plantings":   conn.execute("SELECT COUNT(*) FROM plantings").fetchone()[0],
            "completed":   conn.execute("SELECT COUNT(*) FROM plantings WHERE status='completed'").fetchone()[0],
            "flagged":     conn.execute("SELECT COUNT(*) FROM plantings WHERE status='flagged'").fetchone()[0],
            "checkpoints": conn.execute("SELECT COUNT(*) FROM checkpoints").fetchone()[0],
            "vouchers":    conn.execute("SELECT COUNT(*) FROM vouchers").fetchone()[0],
            "diagnoses":   conn.execute("SELECT COUNT(*) FROM plant_diagnoses").fetchone()[0],
            "cp_analyses": conn.execute("SELECT COUNT(*) FROM checkpoint_analyses").fetchone()[0],
        }
        print("\n✅ Seed complete!")
        for k, v in totals.items():
            print(f"   {k:15s}: {v}")


if __name__ == "__main__":
    seed()
