-- =============================================================
-- Green Pledge – Database Schema
-- All 9 tables with indexes. Raw SQL, no ORM.
-- =============================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- -----------------------------------------------------------
-- 1. DISTRICTS  (all 38 Tamil Nadu districts)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS districts (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  name    TEXT NOT NULL UNIQUE,
  name_ta TEXT NOT NULL
);

-- -----------------------------------------------------------
-- 2. USERS
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  phone       TEXT    NOT NULL UNIQUE,
  district_id INTEGER REFERENCES districts(id),
  role        TEXT    NOT NULL DEFAULT 'user',   -- 'user' | 'admin'
  photo_path  TEXT,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- -----------------------------------------------------------
-- 3. SPECIES
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS species (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name_en         TEXT NOT NULL UNIQUE,
  name_ta         TEXT NOT NULL,
  co2_kg_per_year REAL NOT NULL DEFAULT 10.0,
  description_en  TEXT DEFAULT '',
  description_ta  TEXT DEFAULT ''
);

-- -----------------------------------------------------------
-- 4. SPECIES–DISTRICT SUITABILITY
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS species_district_suitability (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  species_id  INTEGER NOT NULL REFERENCES species(id),
  district_id INTEGER NOT NULL REFERENCES districts(id),
  priority    INTEGER NOT NULL DEFAULT 1,   -- 1 = best, 2 = good, 3 = suitable
  UNIQUE(species_id, district_id)
);
CREATE INDEX IF NOT EXISTS idx_sds_district ON species_district_suitability(district_id);

-- -----------------------------------------------------------
-- 5. PLANTINGS
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS plantings (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id),
  species_id       INTEGER NOT NULL REFERENCES species(id),
  district_id      INTEGER NOT NULL REFERENCES districts(id),
  lat              REAL NOT NULL,
  lng              REAL NOT NULL,
  place_name       TEXT DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'active',
                   -- 'active' | 'completed' | 'flagged'
  planted_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  demo_offset_days INTEGER DEFAULT 0   -- for fast-forward demo feature
);
CREATE INDEX IF NOT EXISTS idx_plantings_user   ON plantings(user_id);
CREATE INDEX IF NOT EXISTS idx_plantings_status ON plantings(status);
CREATE INDEX IF NOT EXISTS idx_plantings_date   ON plantings(planted_at);

-- -----------------------------------------------------------
-- 6. CHECKPOINTS  (Day 1 / 15 / 30)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS checkpoints (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  planting_id          INTEGER NOT NULL REFERENCES plantings(id),
  day                  INTEGER NOT NULL CHECK(day IN (1, 15, 30)),
  photo_path           TEXT,
  lat                  REAL,
  lng                  REAL,
  place_name           TEXT DEFAULT '',
  distance_metres      REAL,
  location_ok          INTEGER DEFAULT 1,   -- 0 = >50 m from original, flagged
  verification_status  TEXT DEFAULT 'VERIFIED',
  exif_lat             REAL,
  exif_lng             REAL,
  exif_distance_metres REAL,
  uploaded_by          INTEGER REFERENCES users(id),
  captured_at          TEXT,
  uploaded_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(planting_id, day)
);
CREATE INDEX IF NOT EXISTS idx_checkpoints_planting ON checkpoints(planting_id);

-- -----------------------------------------------------------
-- 7. REWARD SLABS  (editable from admin panel)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS reward_slabs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  trees_needed INTEGER NOT NULL UNIQUE,
  rupees       INTEGER NOT NULL
);

-- -----------------------------------------------------------
-- 8. VOUCHERS
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS vouchers (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  slab_id      INTEGER NOT NULL REFERENCES reward_slabs(id),
  voucher_code TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL DEFAULT 'pending',
                -- 'pending' | 'approved' | 'redeemed'
  created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  approved_at  DATETIME,
  approved_by  INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_vouchers_user   ON vouchers(user_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_status ON vouchers(status);

-- -----------------------------------------------------------
-- 9. NOTIFICATIONS
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  planting_id INTEGER REFERENCES plantings(id),
  type        TEXT NOT NULL,
                -- 'day1' | 'day15' | 'day30' | 'voucher' | 'general'
  message_en  TEXT NOT NULL,
  message_ta  TEXT NOT NULL,
  channel     TEXT DEFAULT 'in_app',   -- in_app | whatsapp | sms
  is_read     INTEGER DEFAULT 0,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);

-- -----------------------------------------------------------
-- 10. PLANT DIAGNOSES (Plant Doctor)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS plant_diagnoses (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER REFERENCES users(id),
  planting_id     INTEGER REFERENCES plantings(id),
  image_path      TEXT    NOT NULL,
  plant_name      TEXT    DEFAULT '',
  health_status   TEXT    NOT NULL,   -- 'healthy' | 'minor_issue' | 'serious_issue' | 'unclear'
  problem         TEXT    DEFAULT '',
  cause           TEXT    DEFAULT '',
  treatment_json  TEXT    DEFAULT '[]',
  prevention_json TEXT    DEFAULT '[]',
  result_json     TEXT,
  language        TEXT    NOT NULL DEFAULT 'en',
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_plant_diagnoses_user ON plant_diagnoses(user_id, created_at DESC);

-- -----------------------------------------------------------
-- 11. CHECKPOINT ANALYSES (Growth Analysis per checkpoint)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS checkpoint_analyses (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  checkpoint_id  INTEGER NOT NULL UNIQUE REFERENCES checkpoints(id),
  health_status  TEXT    NOT NULL,   -- 'healthy' | 'minor_issue' | 'serious_issue' | 'unavailable'
  growth_score   INTEGER,            -- 0..100
  condition      TEXT    DEFAULT '',
  condition_ta   TEXT    DEFAULT '',
  observation          TEXT    DEFAULT '',
  observation_ta       TEXT    DEFAULT '',
  same_tree            TEXT,               -- 'yes' | 'no' | 'unsure'
  same_tree_confidence INTEGER,            -- 0..100
  same_tree_reason     TEXT    DEFAULT '',
  created_at           DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cp_analyses_cp ON checkpoint_analyses(checkpoint_id);

-- -----------------------------------------------------------
-- 12. GROWTH COMPARISONS (Cached multi-checkpoint comparison)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS growth_comparisons (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  planting_id      INTEGER NOT NULL REFERENCES plantings(id),
  checkpoint_count INTEGER NOT NULL,
  language         TEXT    NOT NULL DEFAULT 'en',
  trend            TEXT    NOT NULL,   -- 'improved' | 'same' | 'declined'
  explanation      TEXT    NOT NULL,
  care_tip         TEXT    NOT NULL,
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(planting_id, checkpoint_count, language)
);

-- -----------------------------------------------------------
-- 13. ADOPTIONS (Tree Adoption)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS adoptions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  planting_id INTEGER NOT NULL UNIQUE REFERENCES plantings(id),
  owner_id    INTEGER NOT NULL REFERENCES users(id),
  adopter_id  INTEGER REFERENCES users(id),
  status      TEXT    NOT NULL DEFAULT 'open',   -- 'open' | 'adopted' | 'cancelled'
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  adopted_at  DATETIME
);
CREATE INDEX IF NOT EXISTS idx_adoptions_status  ON adoptions(status);
CREATE INDEX IF NOT EXISTS idx_adoptions_adopter ON adoptions(adopter_id);

-- -----------------------------------------------------------
-- 14. OFFICER REVIEWS (Officer Dashboard fraud decisions)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS officer_reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  planting_id INTEGER NOT NULL REFERENCES plantings(id),
  decision    TEXT    NOT NULL,   -- 'approve' | 'reject' | 'needs_visit'
  note        TEXT    DEFAULT '',
  decided_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_officer_reviews_planting ON officer_reviews(planting_id);

-- -----------------------------------------------------------
-- 15. WEATHER ALERTS (Tree Health Alerts)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS weather_alerts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  district_id   INTEGER NOT NULL REFERENCES districts(id),
  district_name TEXT    NOT NULL,
  reason        TEXT    NOT NULL,
  message       TEXT    NOT NULL,
  user_id       INTEGER REFERENCES users(id),
  planting_id   INTEGER REFERENCES plantings(id),
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_weather_alerts_created ON weather_alerts(created_at DESC);
