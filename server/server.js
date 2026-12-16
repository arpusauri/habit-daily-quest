require("dotenv").config();
const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { Pool } = require("pg");
const { createClient } = require("@supabase/supabase-js");

const { profileOptions, saveProfile } = require("./profile");
const { claimMonthly, ownsSkin } = require("./monthly");
const { validTarget, setTarget, attachWeeklyGoals } = require("./weeklyGoals");
const { allDays, validDays, missedQuests, progress } = require("./quests");
const { setupPush } = require("./push");
const { setupFriends } = require("./friends");
const { setupSocial } = require("./social");
const { setupParties } = require("./parties");
const { categories, recordSchedule, readActivity } = require("./activity");
const app = express();
app.disable("x-powered-by");
const PORT = process.env.PORT || 5000;

// ==========================================
// HELPER: SANITIZE USER DATA (Sembunyikan sensitive field)
// ==========================================
const sanitizeUser = (user) => {
  if (!user) return user;
  const { supabase_uid, starter_quests_pending, ...safeUser } = user;
  return safeUser;
};

// ==========================================
// RATE LIMITING CONFIGURATION
// ==========================================
const gachaLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({ error: "Terlalu banyak pull, coba lagi nanti" });
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: "Terlalu banyak percobaan login, coba lagi nanti",
    });
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: "Terlalu banyak percobaan register, coba lagi nanti",
    });
  },
});

const checkUsernameLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: "Terlalu banyak percobaan, coba lagi nanti.",
    });
  },
});

// ==========================================
// MIDDLEWARE CONFIGURATION
// ==========================================
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "https://gambit.arpusauri.my.id",
  "https://habit-daily-quest.vercel.app",
  "https://habit-daily-api.bonto.run",
];

const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Accept",
  ],
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));
app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  next();
});
app.use("/api/auth", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "16kb", inflate: false }));
app.use((err, _req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON request." });
  }
  if (err.type === "encoding.unsupported" || err.type === "charset.unsupported") {
    return res.status(415).json({ error: "Unsupported request encoding." });
  }
  next(err);
});

// ==========================================
// DATABASE & SUPABASE AUTH CONFIGURATION
// ==========================================
const databaseCa = process.env.DATABASE_CA_CERT;
let databaseUrl = process.env.DATABASE_URL;
if (databaseCa) {
  const url = new URL(databaseUrl);
  // pg gives URL SSL parameters precedence over the ssl object.
  for (const option of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
    url.searchParams.delete(option);
  }
  databaseUrl = url.toString();
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: databaseCa
    ? { ca: databaseCa.replace(/\\n/g, "\n"), rejectUnauthorized: true }
    : { rejectUnauthorized: false },
});

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("❌ ERROR: Supabase URL atau Anon Key tidak ditemukan!");
  process.exit(1);
}

const authOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const createAuthClient = () => createClient(supabaseUrl, supabaseAnonKey, authOptions);
const supabase = createAuthClient();
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, authOptions);

pool.connect((err, client, release) => {
  if (err) return console.error("❌ Error acquiring client", err.stack);
  console.log("✅ Connected to PostgreSQL database successfully!");
  release();
});

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================
const authenticateUser = async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res
        .status(401)
        .json({ error: "Akses ditolak. Token tidak ditemukan." });
    }

    const token = authHeader.split(" ")[1];
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);

    if (error || !user) {
      return res
        .status(401)
        .json({ error: "Sesi kedaluwarsa atau token tidak valid." });
    }

    const dbUser = await pool.query(
      "SELECT id FROM users WHERE supabase_uid = $1",
      [user.id],
    );

    if (dbUser.rows.length === 0) {
      return res
        .status(404)
        .json({ error: "Profil pemain tidak ditemukan di database game." });
    }

    req.userId = dbUser.rows[0].id;
    next();
  } catch (err) {
    console.error("Auth Middleware Error:", err.message);
    res.status(500).json({ error: "Sistem otentikasi internal error." });
  }
};

// ==========================================
// LIMITED BANNER ROUTES
// ==========================================

async function getActiveLimitedBanner(db, now) {
  const result = await db.query(
    `SELECT * FROM limited_banners
     WHERE is_active = true AND start_date <= $1 AND end_date > $1
     ORDER BY start_date DESC, id DESC LIMIT 1`,
    [now],
  );
  return result.rows[0];
}

app.get("/api/banner/limited-status", async (req, res) => {
  try {
    const now = new Date();
    const [banner, nextResult] = await Promise.all([
      getActiveLimitedBanner(pool, now),
      pool.query(
        `SELECT id, name, start_date AS "startDate" FROM limited_banners
         WHERE is_active = true AND start_date > $1
         ORDER BY start_date ASC, id ASC LIMIT 1`,
        [now],
      ),
    ]);
    const nextBanner = nextResult.rows[0] ?? null;

    if (!banner) {
      return res.json({
        isActive: false,
        currentBanner: null,
        nextBanner,
        message: "Tidak ada limited banner yang aktif saat ini",
      });
    }

    const timeRemaining = new Date(banner.end_date) - now;
    const daysRemaining = Math.ceil(timeRemaining / (1000 * 60 * 60 * 24));
    const hoursRemaining = Math.ceil(
      (timeRemaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60),
    );

    res.json({
      isActive: true,
      currentBanner: {
        id: banner.id,
        name: banner.name,
        rateUpItem: banner.rate_up_item_id,
        rateUpItemName: getFeaturedItem(banner.rate_up_item_id)?.name,
        startDate: banner.start_date,
        endDate: banner.end_date,
        daysRemaining,
        hoursRemaining,
        timeRemaining,
      },
      nextBanner,
    });
  } catch (err) {
    console.error("Banner status error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// FIX [HIGH]: Enforce role admin
app.post("/api/admin/banner/create", authenticateUser, async (req, res) => {
  try {
    const adminCheck = await pool.query(
      "SELECT role FROM users WHERE id = $1",
      [req.userId],
    );
    if (adminCheck.rows[0]?.role !== "admin") {
      return res
        .status(403)
        .json({ error: "Akses ditolak: Hanya untuk Admin." });
    }

    const { name, rateUpItemId, startDate, durationDays } = req.body ?? {};
    if (!getFeaturedItem(rateUpItemId)) {
      return res
        .status(400)
        .json({ error: "Item rate-up harus berupa kosmetik SSR dari gacha." });
    }
    const startDateObj = new Date(typeof startDate === "string" ? startDate : NaN);
    const bannerName = typeof name === "string" ? name.trim() : "";
    if (
      !bannerName || [...bannerName].length > 100 ||
      !Number.isFinite(startDateObj.getTime()) ||
      !Number.isSafeInteger(durationDays) || durationDays < 1
    ) {
      return res.status(400).json({ error: "Data banner tidak valid." });
    }

    const endDateObj = new Date(startDateObj);
    endDateObj.setUTCDate(endDateObj.getUTCDate() + durationDays);
    if (!Number.isFinite(endDateObj.getTime())) {
      return res.status(400).json({ error: "Durasi banner tidak valid." });
    }

    const result = await pool.query(
      `INSERT INTO limited_banners (name, rate_up_item_id, start_date, end_date, is_active)
       VALUES ($1, $2, $3, $4, true) RETURNING *`,
      [bannerName, rateUpItemId, startDateObj, endDateObj],
    );

    res.json({
      message: "Banner created successfully",
      banner: result.rows[0],
    });
  } catch (err) {
    console.error("Create banner error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// FIX [HIGH]: Enforce role admin
app.get("/api/admin/banners", authenticateUser, async (req, res) => {
  try {
    const adminCheck = await pool.query(
      "SELECT role FROM users WHERE id = $1",
      [req.userId],
    );
    if (adminCheck.rows[0]?.role !== "admin") {
      return res
        .status(403)
        .json({ error: "Akses ditolak: Hanya untuk Admin." });
    }

    const result = await pool.query(
      `SELECT * FROM limited_banners ORDER BY start_date DESC`,
    );
    res.json(result.rows);
  } catch (err) {
    console.error("List banners error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// Gacha Pool Data
const COSMETIC_POOL = [
  { id: "r_blue", name: "🔵 Cyan Border", rarity: "R", chance: 0.7 },
  { id: "r_pink", name: "🌸 Pink Text Font", rarity: "R", chance: 0.7 },
  {
    id: "sr_dark",
    name: "🌙 Obsidian Dark Mode Theme",
    rarity: "SR",
    chance: 0.25,
  },
  { id: "sr_gold", name: "👑 Golden Name Tag", rarity: "SR", chance: 0.25 },
  {
    id: "ssr_matrix",
    name: "👾 Animated Cyberpunk Matrix BG",
    rarity: "SSR",
    limited: true,
  },
  { id: "ssr_starforge", name: "✨ Starforge Celestial Theme", rarity: "SSR" },
  { id: "ssr_notepad", name: "📝 Notepad Theme", rarity: "SSR" },
  {
    id: "shop_aurora",
    name: "🌌 Aurora Dream Theme",
    rarity: "SR",
    shopOnly: true,
  },
  {
    id: "shop_crown",
    name: "💎 Diamond Crown Tag",
    rarity: "SSR",
    shopOnly: true,
  },
];

function getFeaturedItem(itemId) {
  return COSMETIC_POOL.find(
    (item) => item.id === itemId && item.rarity === "SSR" && !item.shopOnly,
  );
}

app.get("/", (req, res) => {
  res.status(200).json({ message: "🚀 Backend is alive and running!" });
});

// ==========================================
// AUTH ROUTES
// ==========================================

app.get("/api/auth/check-username", checkUsernameLimiter, async (req, res) => {
  try {
    const { username } = req.query;
    if (typeof username !== "string" || !username.trim() || username.trim().length > 50) {
      return res.status(400).json({ error: "Username wajib diisi!" });
    }

    const result = await pool.query(
      `SELECT id FROM "users" WHERE username = $1 LIMIT 1`,
      [username.trim()],
    );

    res.json({ available: result.rows.length === 0 });
  } catch (err) {
    console.error("Check Username Error:", err.message);
    res.status(500).json({ error: "Gagal cek username." });
  }
});

// FIX [MEDIUM]: Server-side password length check
app.post("/api/auth/register", registerLimiter, async (req, res) => {
  try {
    const { email, password, username } = req.body ?? {};
    if (
      typeof email !== "string" || !email.trim() ||
      typeof password !== "string" || !password ||
      typeof username !== "string" || !username.trim()
    ) {
      return res
        .status(400)
        .json({ error: "Email, password, dan username wajib diisi!" });
    }

    if (password.length < 8) {
      return res
        .status(400)
        .json({ error: "Password minimal harus 8 karakter!" });
    }

    if (username.trim().length > 50) {
      return res.status(400).json({ error: "Username maksimal 50 karakter!" });
    }

    const { data, error } = await createAuthClient().auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) return res.status(400).json({ error: error.message });
    if (!data.user)
      return res.status(400).json({ error: "Registrasi gagal dilakukan." });

    if (data.user.identities?.length === 0) {
      return res.status(201).json({
        message: "Silakan cek email untuk langkah berikutnya.",
        session: null,
      });
    }

    try {
      await pool.query(
        `INSERT INTO "users" (username, gems, level, exp, supabase_uid) 
         VALUES ($1, 1000, 1, 0, $2)`,
        [username.trim(), data.user.id],
      );
    } catch (dbErr) {
      await supabaseAdmin.auth.admin
        .deleteUser(data.user.id)
        .catch((e) => console.error("Rollback Auth Error:", e.message));

      if (dbErr.code === "23505") {
        return res.status(400).json({ error: "Username sudah dipakai!" });
      }
      throw dbErr;
    }

    res.status(201).json({
      message:
        "Registrasi berhasil! Silakan cek email untuk verifikasi jika diaktifkan.",
      session: data.session,
    });
  } catch (err) {
    console.error("Register Error:", err.message);
    res.status(500).json({ error: "Server error saat mendaftarkan user." });
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const { identifier, password } = req.body ?? {};
    if (
      typeof identifier !== "string" || !identifier.trim() ||
      typeof password !== "string" || !password
    ) {
      return res
        .status(400)
        .json({ error: "Email/Username dan password wajib diisi!" });
    }

    let email = identifier.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!isEmail) {
      const result = await pool.query(
        "SELECT supabase_uid FROM users WHERE username = $1",
        [email],
      );

      if (result.rows.length === 0 || !result.rows[0].supabase_uid) {
        return res
          .status(400)
          .json({ error: "Email/Username atau Password salah." });
      }

      const { data: adminData, error: adminError } =
        await supabaseAdmin.auth.admin.getUserById(result.rows[0].supabase_uid);

      if (adminError || !adminData?.user?.email) {
        return res
          .status(400)
          .json({ error: "Email/Username atau Password salah." });
      }

      email = adminData.user.email;
    }

    const { data, error } = await createAuthClient().auth.signInWithPassword({
      email,
      password,
    });
    if (error?.status === 429) {
      return res.status(429).json({ error: "Terlalu banyak percobaan login, coba lagi nanti." });
    }
    if (error || !data.session) {
      return res
        .status(400)
        .json({ error: "Email/Username atau Password salah." });
    }

    res.json({
      message: "Login sukses!",
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
    });
  } catch (err) {
    console.error("Login Error:", err.message);
    res.status(500).json({ error: "Server error saat login." });
  }
});

// ==========================================
// SECURE GAME ROUTES
// ==========================================

setupPush(app, pool, authenticateUser);

// Call inside a transaction so completions and shield purchases share the player lock.
async function refreshQuestDay(client, userId) {
  const result = await client.query(
    `SELECT users.*, TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD') AS quest_day
     FROM users WHERE id = $1 FOR UPDATE`,
    [userId],
  );
  if (result.rows.length === 0) return null;

  const { quest_day: questDay, ...user } = result.rows[0];
  if (user.last_reset === questDay) return user;

  // Each shield covers one missed day for all of the player's quests.
  // Spend shields oldest-first. If they run out, only streaks with missed days break.
  const updated = await client.query(
    `${missedQuests(true)},
     missed AS (SELECT COALESCE(MAX(missed_days), 0) AS days FROM quests),
     refreshed AS (
       UPDATE habits h
       SET is_completed = CASE WHEN h.completed_at::date = CURRENT_DATE
                               THEN h.is_completed ELSE false END,
           best_streak = greatest(h.best_streak,h.streak),
           streak = CASE WHEN quests.missed_days > $2
                         THEN 0 ELSE h.streak END
       FROM quests CROSS JOIN missed
       WHERE h.id = quests.id
         AND ((h.is_completed AND h.completed_at::date IS DISTINCT FROM CURRENT_DATE)
              OR quests.missed_days > $2)
     )
     UPDATE users u
     SET last_reset = $3, streak_shield = GREATEST($2 - missed.days, 0)
     FROM missed WHERE u.id = $1
     RETURNING u.*`,
    [userId, Math.max(user.streak_shield ?? 0, 0), questDay],
  );
  return updated.rows[0];
}

const { weeklyBoss, unlockBossBadges, claimBoss, bossHistory } = require("./boss");
const damageRates = { R: 2, SR: 5, SSR: 10 };
const itemBonuses = {
  ...Object.fromEntries(COSMETIC_POOL.map(item => [item.id, damageRates[item.rarity]])),
  gold: 5, mono: 10, flare: 10, prism: 10,
};
function equipmentBonus(user) {
  return Math.min(30, [user.equipped_border, user.equipped_font, user.equipped_theme]
    .reduce((sum, item) => sum + (itemBonuses[item] ?? 0), 0));
}

app.post("/api/boss/:week/claim", authenticateUser, async (req, res) => {
  const player = await claimBoss(pool, req.userId, req.params.week);
  if (!player) return res.status(409).json({ error: "Reward unavailable. Refresh the quest board." });
  res.json(player);
});

async function recordAchievements(client, userId) {
  const result = await client.query("SELECT * FROM public.record_achievements($1)", [userId]);
  return result.rows;
}

app.post("/api/monthly/:month/claim", authenticateUser, async (req, res) => {
  const { month } = req.params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return res.status(400).json({ error: "Invalid challenge month." });
  }
  if (!await claimMonthly(pool, req.userId, month)) {
    return res.status(409).json({ error: "This monthly reward is unavailable or already claimed." });
  }
  res.json({ id: req.userId, month });
});

app.post("/api/companion", authenticateUser, async (req, res) => {
  const { species, name = "", skin = null } = req.body ?? {};
  if ((species !== null && !["sprig", "ember", "ripple"].includes(species)) ||
      typeof name !== "string" || Array.from(name.trim()).length > 20 ||
      /[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(name)) {
    return res.status(400).json({ error: "Choose a companion and use up to 20 characters for its name." });
  }
  const companion = species === null ? null : { species, name: name.trim() };
  if (skin !== null) {
    if (!companion || !await ownsSkin(pool, req.userId, species, skin)) {
      return res.status(403).json({ error: "Choose a skin you own for this companion." });
    }
    companion.skin = skin;
  }
  const result = await pool.query(
    `UPDATE users SET profile = CASE WHEN $2::jsonb IS NULL THEN profile - 'companion'
       ELSE jsonb_set(profile, '{companion}', $2::jsonb) END
     WHERE id = $1 RETURNING profile->'companion' AS companion`,
    [req.userId, companion && JSON.stringify(companion)]);
  res.json(result.rows[0]);
});

app.post("/api/profile", authenticateUser, async (req, res) => {
  try {
    await saveProfile(pool, req, res);
  } catch (err) {
    console.error("Profile save error:", err.message);
    res.status(500).json({ error: "Could not save your profile." });
  }
});

app.post("/api/achievements/:id/:action", authenticateUser, async (req, res) => {
  const { id, action } = req.params;
  if (!/^[a-zA-Z]+_[1-9][0-9]{0,8}$/.test(id) ||
      !["claim", "equip", "unequip"].includes(action)) {
    return res.status(400).json({ error: "Invalid achievement action." });
  }

  try {
    if (action === "claim") {
      // The conditional update and the balance change are one atomic statement.
      const result = await pool.query(
        `WITH claimed AS (
           UPDATE public.player_achievements
           SET claimed_at = now()
           WHERE user_id = $1 AND achievement_id = $2 AND claimed_at IS NULL
           RETURNING user_id, achievement_id, claimed_at
         )
         UPDATE public.users u
         SET gems = COALESCE(u.gems, 0) + d.gems,
             shards = COALESCE(u.shards, 0) + d.shards
         FROM claimed c JOIN public.achievement_definitions d ON d.id = c.achievement_id
         WHERE u.id = c.user_id
         RETURNING u.gems, u.shards, c.claimed_at AS "claimedAt"`,
        [req.userId, id],
      );
      if (!result.rows.length) {
        return res.status(409).json({ error: "Reward already claimed or not unlocked." });
      }
      return res.json(result.rows[0]);
    }

    const result = await pool.query(
      `WITH owned AS (
         SELECT id, array_remove(ARRAY[equipped_badge, badge_two, badge_three], NULL) AS pins
         FROM public.users WHERE id = $1 FOR UPDATE
       ), change AS (
         SELECT id, CASE WHEN $3 THEN array_append(pins, $2::text)
                         ELSE array_remove(pins, $2::text) END AS pins
         FROM owned WHERE CASE WHEN $3 THEN cardinality(pins) < 3 AND NOT ($2 = ANY(pins))
                               ELSE $2 = ANY(pins) END
       )
       UPDATE public.users u SET equipped_badge = c.pins[1], badge_two = c.pins[2], badge_three = c.pins[3]
       FROM change c WHERE u.id = c.id AND EXISTS (
         SELECT 1 FROM public.player_achievements WHERE user_id = u.id AND achievement_id = $2
       )
       RETURNING equipped_badge, badge_two, badge_three`,
      [req.userId, id, action === "equip"],
    );
    if (!result.rows.length) return res.status(409).json({ error: "Badge unavailable." });
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Achievement error:", err.message);
    res.status(500).json({ error: "Could not update achievement." });
  }
});

async function activeHabits(client, userId) {
  const { rows } = await client.query(
    "SELECT * FROM habits WHERE user_id=$1 AND NOT archived ORDER BY sort_order, id", [userId],
  );
  return attachWeeklyGoals(client, rows);
}

// Read the whole board while the mutation still holds the player lock.
async function boardSnapshot(client, userId) {
  const habits = await activeHabits(client, userId);
  const questProgress = await progress(client, userId);
  const boss = await weeklyBoss(client, { id: userId });
  return { habits, questProgress, boss };
}

const starterQuests = [
  { name: "Read for 10 minutes", category: "Study" },
  { name: "Go for a run", category: "Fitness", weekdays: [6, 7] },
  { name: "Write in my journal", category: "Personal", weeklyTarget: 3 },
];

function questTextError(name, description) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 255 || name.includes("\0")) {
    return "Enter a quest name of 1 to 255 characters.";
  }
  if (typeof description !== "string" || description.length > 500 || description.includes("\0")) {
    return "Descriptions must be at most 500 characters.";
  }
}

function validReminder(time) {
  return time === null || (typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
}

async function insertQuest(client, userId, { name, description = "", category, weekdays = allDays, weeklyTarget = null, reminderTime = null }) {
  const { rows: [habit] } = await client.query(
    `INSERT INTO habits (user_id,name,is_completed,streak,sort_order,weekdays,category,weekly_start,description,reminder_time,reminder_set_at)
     VALUES ($1,$2,false,0,
       (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM habits WHERE user_id=$1),
       $3,$4,CASE WHEN $5::boolean THEN CURRENT_DATE END,$6,$7::time,
       CASE WHEN $7::time IS NOT NULL THEN CURRENT_TIMESTAMP END) RETURNING *`,
    [userId, name.trim(), weekdays, category, weeklyTarget !== null, description.trim(), reminderTime],
  );
  if (weeklyTarget !== null) await setTarget(client, habit.id, weeklyTarget, false);
  await recordSchedule(client, habit);
  return habit;
}

async function refreshDashboardPlayer(userId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const player = await refreshQuestDay(client, userId);
    if (player) {
      // refreshQuestDay holds the player lock through creation and the flag update.
      if (player.starter_quests_pending) {
        await client.query("UPDATE users SET starter_quests_pending=false WHERE id=$1", [userId]);
        const existing = await client.query("SELECT 1 FROM habits WHERE user_id=$1 LIMIT 1", [userId]);
        if (!existing.rows.length) {
          for (const quest of starterQuests) await insertQuest(client, userId, quest);
          player.starterQuestsAdded = true;
        }
      }
      const login = await client.query(
        `UPDATE users SET last_login = CURRENT_DATE
         WHERE id = $1 AND last_login IS DISTINCT FROM CURRENT_DATE
         RETURNING last_login`,
        [userId],
      );
      if (login.rows.length) player.last_login = login.rows[0].last_login;
      player.newAchievements = await recordAchievements(client, userId);
      const earned = await client.query(
        `SELECT d.id, a.unlocked_at AS "unlockedAt", a.claimed_at AS "claimedAt", d.gems, d.shards
         FROM public.player_achievements a
         JOIN public.achievement_definitions d ON d.id = a.achievement_id
         WHERE a.user_id = $1`,
        [userId],
      );
      player.achievements = earned.rows;
      player.questProgress = await progress(client, userId);
      player.boss = await weeklyBoss(client, player);
      player.bossHistory = await bossHistory(client, userId);
      player.itemBonuses = itemBonuses;
      Object.assign(player, (await client.query("SELECT * FROM boss_stats($1)", [userId])).rows[0]);
    }
    const habits = await activeHabits(client, userId);
    const totals = await client.query(
      `SELECT count(*) FILTER (WHERE completed_count > 0)::int AS active,
              coalesce(sum(completed_count),0)::int AS completed
       FROM daily_activity WHERE user_id=$1`, [userId],
    );
    const reset = await client.query(
      "SELECT (CURRENT_DATE + 1)::timestamptz AS next_reset_at",
    );
    await client.query("COMMIT");
    return { player, habits, totals: totals.rows[0], nextQuestResetAt: reset.rows[0].next_reset_at };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

app.get("/api/dashboard", authenticateUser, async (req, res) => {
  try {
    const userId = req.userId;
    const { player: user, habits, totals, nextQuestResetAt } = await refreshDashboardPlayer(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const inventoryResult = await pool.query(
      "SELECT item_id FROM inventory WHERE user_id = $1",
      [userId],
    );

    const leaderboardResult = await pool.query(
      `SELECT COUNT(*) as rank FROM users WHERE level > $1 OR (level = $1 AND exp > $2)`,
      [user.level, user.exp || 0],
    );
    const leaderboardRank = (parseInt(leaderboardResult.rows[0].rank) || 0) + 1;

    const totalPlayersResult = await pool.query(
      "SELECT COUNT(*) as total FROM users",
    );
    const totalPullsResult = await pool.query(
      `SELECT COUNT(*) as total FROM gacha_history WHERE user_id = $1`,
      [userId],
    );
    const cosmeticsCountResult = await pool.query(
      `SELECT COUNT(DISTINCT item_id) as total FROM inventory WHERE user_id = $1`,
      [userId],
    );

    res.json({
      user: {
        ...sanitizeUser(user),
        profileOptions,
        inventory: inventoryResult.rows.map((row) => row.item_id),
        leaderboardRank,
        totalPlayers: parseInt(totalPlayersResult.rows[0].total) || 0,
        totalPulls: parseInt(totalPullsResult.rows[0].total) || 0,
        totalQuestsCompleted: totals.completed,
        activeDays: totals.active,
        cosmeticsCount: parseInt(cosmeticsCountResult.rows[0].total) || 0,
      },
      habits,
      nextQuestResetAt,
    });
  } catch (err) {
    console.error("Dashboard error:", err.message);
    res.status(500).json({ error: "Server error loading dashboard" });
  }
});

function isGameId(value) {
  const id = typeof value === "string" && /^[1-9][0-9]{0,9}$/.test(value)
    ? Number(value)
    : value;
  return Number.isInteger(id) && id > 0 && id <= 2147483647;
}

// FIX [LOW]: DB Transaction for habit completion
app.post("/api/habits/:id/complete", authenticateUser, async (req, res) => {
  const habitId = req.params.id;
  if (!isGameId(habitId)) {
    return res.status(400).json({ error: "ID quest tidak valid." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userId = req.userId;

    const user = await refreshQuestDay(client, userId);
    if (!user) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }
    let { gems, level, exp } = user;
    level ??= 1;

    const habitCheck = await client.query(
      `SELECT CURRENT_DATE::text AS game_day, completed_at::date = CURRENT_DATE AS completed_today,
              EXTRACT(ISODOW FROM CURRENT_DATE)::int = ANY(weekdays) AS due,
              weekly_start IS NOT NULL AS flexible,
              (SELECT cardinality(days)>=target FROM weekly_goal(h.id,CURRENT_DATE)) AS met
       FROM habits h WHERE id = $1 AND user_id = $2 AND NOT archived FOR UPDATE`,
      [habitId, userId],
    );
    if (habitCheck.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Habit not found" });
    }
    if (req.body?.gameDay && req.body.gameDay !== habitCheck.rows[0].game_day) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "The day changed. Check today's quests and try again." });
    }
    const { flexible, met } = habitCheck.rows[0];
    if (flexible && met !== false) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Weekly goal already met. Come back Monday." });
    }
    if (!habitCheck.rows[0].due) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Quest is not scheduled today." });
    }
    if (habitCheck.rows[0].completed_today) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Habit already completed today!" });
    }

    // Only the first recorded clear for this quest and game day earns rewards.
    const clear = await client.query(
      `INSERT INTO habit_completions(habit_id,game_day,cleared_at)
       VALUES ($1,CURRENT_DATE,CURRENT_TIMESTAMP)
       ON CONFLICT (habit_id,game_day) DO NOTHING RETURNING habit_id`, [habitId],
    );
    if (!clear.rows.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Habit already completed today!" });
    }

    const activityResult = await client.query(
      `INSERT INTO daily_activity (user_id, activity_date, completed_count)
       VALUES ($1, CURRENT_DATE, 1)
       ON CONFLICT (user_id, activity_date)
       DO UPDATE SET completed_count = COALESCE(daily_activity.completed_count, 0) + 1
       RETURNING completed_count`,
      [userId],
    );
    const completedToday = Number(activityResult.rows[0].completed_count) - 1;

    let earnedExp = 50;
    let earnedGems = 30;
    if (completedToday >= 10) {
      earnedExp = 5;
      earnedGems = 3;
    } else if (completedToday >= 5) {
      earnedExp = 25;
      earnedGems = 15;
    }

    const completed = await client.query(
      `UPDATE habits
       SET is_completed = true, completed_at = CURRENT_TIMESTAMP,
           best_streak = CASE WHEN weekly_start IS NULL THEN greatest(best_streak,COALESCE(streak,0)+1) ELSE best_streak END,
           streak = CASE WHEN weekly_start IS NULL THEN COALESCE(streak, 0) + 1 ELSE 0 END
       WHERE id = $1 AND user_id = $2 RETURNING streak`,
      [habitId, userId],
    );

    const questProgress = await progress(client, userId, true, !flexible);
    const boss = await weeklyBoss(client, user, equipmentBonus(user), {
      habitId: Number(habitId), streak: completed.rows[0].streak, bonuses: questProgress.bonuses,
    });
    const stats = (await client.query("SELECT * FROM boss_stats($1)", [userId])).rows[0];
    gems += earnedGems + questProgress.bonuses.reduce((sum, bonus) => sum + bonus.gems, 0);
    exp += earnedExp;

    const EXP_NEEDED = 100;
    while (exp >= EXP_NEEDED) {
      level += 1;
      exp -= EXP_NEEDED;
    }

    await client.query(
      "UPDATE users SET gems = $1, level = $2, exp = $3 WHERE id = $4",
      [gems, level, exp, userId],
    );

    const updatedUser = await client.query(
      "SELECT * FROM users WHERE id = $1",
      [userId],
    );
    const habits = await activeHabits(client, userId);
    const inventoryResult = await client.query(
      "SELECT item_id FROM inventory WHERE user_id = $1",
      [userId],
    );

    const newAchievements = await recordAchievements(client, userId);
    if (boss.strike) newAchievements.push(...await unlockBossBadges(client, userId, stats, boss));
    await client.query(`INSERT INTO social_completions
      (player_id, game_day, happened_at, perfect, new_level, boss_name, party_id)
      VALUES ($1,CURRENT_DATE,CURRENT_TIMESTAMP,$2,$3,$4,(
        SELECT p.id FROM quest_party_members m JOIN quest_parties p ON p.id=m.party_id
        WHERE m.player_id=$1 AND m.joined AND m.monday=date_trunc('week',CURRENT_DATE)::date
          AND p.started_at<=CURRENT_TIMESTAMP
      ))`,
      [userId, questProgress.bonuses.some(b => b.id === "perfect"),
        level > (user.level ?? 1) ? level : null,
        boss.strike && boss.damage === boss.hp ? boss.name : null]);
    await client.query("COMMIT");

    res.json({
      user: {
        ...sanitizeUser(updatedUser.rows[0]),
        boss, ...stats, itemBonuses,
        questProgress,
        newAchievements,
        inventory: inventoryResult.rows.map((row) => row.item_id),
      },
      habits,
      rewardInfo: {
        earnedExp,
        earnedGems,
        tier:
          completedToday >= 10 ? "10%" : completedToday >= 5 ? "50%" : "100%",
      },
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

app.get("/api/activity", authenticateUser, async (req, res) => {
  res.set("Cache-Control","private, no-store").json(await readActivity(pool, req.userId));
});

app.get("/api/activity-history", authenticateUser, async (req, res) => {
  try {
    const userId = req.userId;
    const result = await pool.query(
      `SELECT TO_CHAR(activity_date, 'YYYY-MM-DD') AS date, completed_count
       FROM daily_activity WHERE user_id = $1 ORDER BY activity_date ASC`,
      [userId],
    );

    const formattedData = result.rows.map((row) => {
      const count = parseInt(row.completed_count) || 0;
      let level = 0;
      if (count >= 10) level = 4;
      else if (count >= 5) level = 3;
      else if (count >= 3) level = 2;
      else if (count >= 1) level = 1;

      return { date: row.date, count, level };
    });

    res.json(formattedData);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  }
});

const LEADERBOARD_PAGE_SIZE = 10;
setupFriends(app, pool, authenticateUser, isGameId);
setupSocial(app, pool, authenticateUser, isGameId);
setupParties(app, pool, authenticateUser, isGameId);

app.get("/api/leaderboard/:type", authenticateUser, async (req, res) => {
  const { type } = req.params;
  if (type !== "level" && type !== "streak") {
    return res.status(404).json({ error: "Leaderboard tidak ditemukan." });
  }

  const { page: rawPage = "1", q: rawSearch = "", scope = "global" } = req.query;
  if (
    !["global", "friends"].includes(scope) ||
    typeof rawPage !== "string" || !/^[1-9][0-9]*$/.test(rawPage) ||
    typeof rawSearch !== "string" || rawSearch.trim().length > 50
  ) {
    return res.status(400).json({ error: "Parameter leaderboard tidak valid." });
  }

  const offset = (Number(rawPage) - 1) * LEADERBOARD_PAGE_SIZE;
  if (!Number.isSafeInteger(offset)) {
    return res.status(400).json({ error: "Halaman leaderboard tidak valid." });
  }

  const search = rawSearch.trim();
  const searchById = /^[0-9]+$/.test(search);
  const searchValue = searchById ? search.replace(/^0+(?=[0-9])/, "") : search;
  const players = type === "streak"
    ? `${missedQuests(false)}
       SELECT u.id, u.username, u.level, u.last_login, u.equipped_border,
              u.equipped_font,
              COALESCE(MAX(CASE WHEN q.missed_days > COALESCE(u.streak_shield, 0)
                           THEN 0 ELSE q.streak END), 0) AS max_streak
       FROM users u LEFT JOIN quests q ON q.user_id = u.id
       GROUP BY u.id`
    : `SELECT id, username, level, exp, last_login, equipped_border,
              equipped_font, 0 AS max_streak FROM users`;
  const audience = scope === "friends" ? `WHERE players.id = $1 OR players.id IN (
    SELECT CASE WHEN sender_id=$1 THEN recipient_id ELSE sender_id END
    FROM friendships WHERE accepted_at IS NOT NULL AND (sender_id=$1 OR recipient_id=$1)
  )` : "";
  const rank = type === "streak"
    ? "ROW_NUMBER() OVER (ORDER BY max_streak DESC, level DESC, id ASC)"
    : "RANK() OVER (ORDER BY level DESC, COALESCE(exp, 0) DESC)";

  try {
    const result = await pool.query(
      `WITH players AS (${players}),
       ranked AS (SELECT players.*, ${rank} AS player_rank FROM players ${audience}),
       page AS (
         SELECT * FROM ranked
         WHERE $2 = '' OR CASE WHEN $3::boolean THEN id::text = $2
                               ELSE strpos(lower(username), lower($2)) > 0 END
         ORDER BY player_rank, id
         LIMIT $4 OFFSET $5
       )
       SELECT
         COALESCE(
           (SELECT json_agg(page ORDER BY player_rank, id) FROM page),
           '[]'::json
         ) AS leaderboard,
         (SELECT json_build_object('rank', player_rank, 'maxStreak', max_streak)
          FROM ranked WHERE id = $1) AS standing`,
      [req.userId, searchValue, searchById, LEADERBOARD_PAGE_SIZE + 1, offset],
    );
    const { leaderboard, standing } = result.rows[0];

    res.set("Cache-Control", "private, no-store").json({
      leaderboard: leaderboard.slice(0, LEADERBOARD_PAGE_SIZE),
      hasNextPage: leaderboard.length > LEADERBOARD_PAGE_SIZE,
      standing,
    });
  } catch (err) {
    console.error("Leaderboard error:", err.message);
    res.status(500).json({ error: "Gagal mengambil data leaderboard." });
  }
});

app.get("/api/players/:id/showcase", authenticateUser, async (req, res) => {
  const playerId = req.params.id;
  if (!isGameId(playerId)) {
    return res.status(400).json({ error: "ID pemain tidak valid." });
  }

  try {
    // Each parameter uses the type of the column it is compared with.
    const result = await pool.query(
      `SELECT u.id, u.username, u.level, u.created_at, u.equipped_theme, stats.*,
              u.equipped_border, u.equipped_font, u.equipped_badge,
              u.badge_two, u.badge_three, u.profile,
              ARRAY(SELECT a.achievement_id FROM public.player_achievements a
                    WHERE a.user_id = u.id) AS "achievementIds",
              activity.total_quests_completed AS "totalQuestsCompleted",
              activity.active_days AS "activeDays",
              (SELECT COUNT(DISTINCT item_id) FROM inventory WHERE user_id = $2) AS "cosmeticsCount",
              (SELECT COUNT(*) FROM gacha_history WHERE user_id = $3) AS "totalPulls"
       FROM users u
       CROSS JOIN LATERAL boss_stats(u.id) stats
       CROSS JOIN (
         SELECT COALESCE(SUM(completed_count), 0) AS total_quests_completed,
                COUNT(*) FILTER (WHERE completed_count > 0) AS active_days
         FROM daily_activity WHERE user_id = $4
       ) activity
       WHERE u.id = $1`,
      [playerId, playerId, playerId, playerId],
    );
    const player = result.rows[0];
    if (!player) {
      return res.status(404).json({ error: "Pemain tidak ditemukan." });
    }

    res.json({
      player: {
        ...player,
        totalQuestsCompleted: Number(player.totalQuestsCompleted),
        activeDays: Number(player.activeDays),
        cosmeticsCount: Number(player.cosmeticsCount),
        totalPulls: Number(player.totalPulls),
      },
    });
  } catch (err) {
    console.error("Player showcase error:", err.message);
    res.status(500).json({ error: "Gagal mengambil showcase pemain." });
  }
});

// Called with the player locked, including when two devices edit at once.
async function matchingQuest(client, userId, name, category, days, exceptId = null, flexible = false) {
  const { rows } = await client.query(
    `SELECT * FROM habits WHERE user_id=$1 AND NOT archived AND name=$2 AND category=$3
     AND (weekly_start IS NOT NULL)=$6 AND weekdays @> $4::int[] AND weekdays <@ $4::int[] AND id IS DISTINCT FROM $5::int
     ORDER BY id LIMIT 1`, [userId, name, category, days, exceptId, flexible],
  );
  return rows[0];
}

app.post("/api/habits/:id/archive", authenticateUser, async (req, res) => {
  const archived = req.body?.archived;
  if (!isGameId(req.params.id) || typeof archived !== "boolean") {
    return res.status(400).json({ error: "Invalid archive request." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await refreshQuestDay(client, req.userId);
    const { rows: [habit] } = await client.query(`UPDATE habits SET archived=$3, edit_revision=edit_revision+1,
        resumed_on=CASE WHEN $3 THEN resumed_on ELSE CURRENT_DATE END,
        is_completed=coalesce(completed_at::date=CURRENT_DATE,false)
      WHERE user_id=$1 AND id=$2 AND archived<>$3 RETURNING *`,
      [req.userId,req.params.id,archived]);
    if (!habit) {
      await client.query("ROLLBACK");
      return res.status(404).json({error:"Quest unavailable or already updated."});
    }
    if (!archived && await matchingQuest(client, req.userId, habit.name, habit.category, habit.weekdays, habit.id, !!habit.weekly_start)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "An identical quest is already active." });
    }
    await recordSchedule(client,habit);
    const board = await boardSnapshot(client, req.userId);
    await client.query("COMMIT");
    res.json(board);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error(error.message);
    res.status(500).json({error:"Could not update archive."});
  } finally {
    client.release();
  }
});

app.patch("/api/habits/:id/schedule", authenticateUser, async (req, res) => {
  const { name, description, revision, reminderTime } = req.body ?? {};
  const editingReminder = reminderTime !== undefined;
  if (editingReminder && !validReminder(reminderTime)) {
    return res.status(400).json({ error: "Choose a reminder time in HH:MM format." });
  }
  const editingText = name !== undefined || description !== undefined;
  if (editingText) {
    const error = questTextError(name, description);
    if (error) return res.status(400).json({ error });
  }
  if ((editingText || editingReminder) && !Number.isInteger(revision)) {
    return res.status(400).json({ error: "Missing quest revision." });
  }
  const target = req.body?.weeklyTarget;
  const days = target != null ? allDays : req.body?.weekdays;
  const category = req.body?.category;
  if (category !== undefined && !categories.has(category)) {
    return res.status(400).json({error:"Invalid category."});
  }
  if (!isGameId(req.params.id) || !validDays(days) || (target != null && !validTarget(target))) {
    return res.status(400).json({ error: "Choose at least one valid weekday." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await refreshQuestDay(client, req.userId);
    const previous = req.body.previous;
    const { rows: [current] } = await client.query(
      `SELECT weekdays, category, weekly_start, edit_revision,
          (SELECT target FROM weekly_goal(h.id,CURRENT_DATE+7)) AS planned
       FROM habits h WHERE user_id=$1 AND id=$2 AND NOT archived`,
      [req.userId, req.params.id],
    );
    if (!current) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Quest not found." });
    }
    const daysChanged = days.length !== current.weekdays.length ||
      current.weekdays.some(day => !days.includes(day));
    if (((editingText || editingReminder) && revision !== current.edit_revision) ||
        !!current.weekly_start !== (target != null) || (previous !== undefined &&
        (previous?.category !== current.category || !validDays(previous.weekdays) ||
         (previous.weeklyTarget ?? null) !== current.planned ||
         previous.weekdays.length !== current.weekdays.length ||
         current.weekdays.some(day => !previous.weekdays.includes(day))))) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This quest changed. Close and reopen the editor to see the latest version." });
    }
    const result = await client.query(
      `UPDATE habits SET weekdays=$1, category=coalesce($4,category),
         name=coalesce($5,name), description=coalesce($6,description), edit_revision=edit_revision+1,
         reminder_time=CASE WHEN $7 THEN $8::time ELSE reminder_time END,
         reminder_set_at=CASE WHEN $7 AND reminder_time IS DISTINCT FROM $8::time
           THEN CURRENT_TIMESTAMP ELSE reminder_set_at END
       WHERE user_id=$2 AND id=$3 AND NOT archived RETURNING *`,
      [days, req.userId, req.params.id, category ?? null, name?.trim(), description?.trim(), editingReminder, reminderTime],
    );
    const habit = result.rows[0];
    if (!habit) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Quest not found." });
    }
    if (await matchingQuest(client, req.userId, habit.name, habit.category, days, habit.id, !!habit.weekly_start)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "An identical quest is already active." });
    }
    if (target != null && target !== current.planned) await setTarget(client, habit.id, target, true);
    if (daysChanged) await recordSchedule(client, habit);
    const board = await boardSnapshot(client, req.userId);
    await client.query("COMMIT");
    res.json({ habit: board.habits.find(h => h.id === habit.id), ...board });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error(error.message);
    res.status(500).json({ error: "Could not save quest." });
  } finally {
    client.release();
  }
});

app.post("/api/habits", authenticateUser, async (req, res) => {
  const { name, description = "", weeklyTarget = null, category = "General", reminderTime = null } = req.body ?? {};
  if (!validReminder(reminderTime)) return res.status(400).json({ error: "Choose a reminder time in HH:MM format." });
  if (weeklyTarget !== null && !validTarget(weeklyTarget)) {
    return res.status(400).json({ error: "Choose a weekly goal of 1 to 7 days." });
  }
  const weekdays = weeklyTarget !== null || req.body?.weekdays === undefined ? allDays : req.body.weekdays;
  if (!categories.has(category)) return res.status(400).json({error:"Invalid category."});
  if (!validDays(weekdays)) return res.status(400).json({ error: "Invalid schedule." });
  const userId = req.userId;

  const error = questTextError(name, description);
  if (error) return res.status(400).json({ error });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await refreshQuestDay(client, userId);
    const existing = await matchingQuest(client, userId, name.trim(), category, weekdays, null, weeklyTarget !== null);
    const habit = existing ?? await insertQuest(client, userId, { name, description, weekdays, category, weeklyTarget, reminderTime });
    const board = await boardSnapshot(client, userId);
    await client.query("COMMIT");
    res.json({ habit: board.habits.find(h => h.id === habit.id), alreadyExists: !!existing, ...board });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err.message);
    res.status(500).json({ error: "Server error creating habit" });
  } finally {
    client.release();
  }
});

// Bonus styles share the parent cosmetic's ownership without inflating item counts.
const equipment = new Map([
  ...["sr_dark", "ssr_matrix", "ssr_starforge", "ssr_notepad", "shop_aurora"]
    .map(id => [id, { slot: "equipped_theme" }]),
  ...["r_pink", "sr_gold", "shop_crown"].map(id => [id, { slot: "equipped_font" }]),
  ["r_blue", { slot: "equipped_border" }],
  ["gold", { slot: "equipped_border", parent: "sr_gold" }],
  ["prism", { slot: "equipped_border", parent: "shop_crown" }],
  ["flare", { slot: "equipped_border", level: 25 }],
  ["mono", { slot: "equipped_font", parent: "ssr_notepad" }],
]);

function changeEquipment(remove) {
  return async (req, res) => {
    const { itemId } = req.body ?? {};
    const item = equipment.get(itemId);
    if (!item) return res.status(400).json({ error: "Unknown cosmetic." });
    const { slot, level, parent } = item;
    try {
      // The column comes only from the fixed slot list above.
      const result = await pool.query(
        `UPDATE users AS u SET ${slot} = CASE WHEN $3 THEN NULL ELSE $2 END
         WHERE u.id = $1 AND CASE
           WHEN $3 THEN u.${slot} = $2
           WHEN $4::integer IS NOT NULL THEN u.level >= $4
           ELSE EXISTS (SELECT 1 FROM inventory WHERE user_id = u.id AND item_id = $5)
         END
         RETURNING u.id, u.username, u.gems, u.equipped_border, u.equipped_font,
                   u.equipped_theme, ARRAY(SELECT item_id FROM inventory WHERE user_id = u.id) AS inventory`,
        [req.userId, itemId, remove, level ?? null, parent ?? itemId],
      );
      if (!result.rows.length) return res.status(409).json({ error: "Cosmetic unavailable." });
      res.json({ user: result.rows[0] });
    } catch (err) {
      console.error("Equipment error:", err.message);
      res.status(500).json({ error: "Could not update equipment." });
    }
  };
}

app.post("/api/gacha/equip", authenticateUser, changeEquipment(false));
app.post("/api/gacha/unequip", authenticateUser, changeEquipment(true));

app.delete("/api/habits/:id", authenticateUser, async (req, res) => {
  const habitId = req.params.id;
  if (!isGameId(habitId)) {
    return res.status(400).json({ error: "ID quest tidak valid." });
  }

  const userId = req.userId;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await refreshQuestDay(client, userId);
    const { rows: [deleted] } = await client.query(
      "DELETE FROM habits WHERE id=$1 AND user_id=$2 RETURNING id",
      [habitId, userId],
    );
    if (!deleted) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Quest no longer exists." });
    }
    const board = await boardSnapshot(client, userId);
    await client.query("COMMIT");
    res.json({ deletedId: deleted.id, ...board });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err.message);
    res.status(500).json({ error: "Server error deleting habit" });
  } finally {
    client.release();
  }
});

// FIX [LOW]: Supporting DB client parameter for Atomic Transactions
const HARD_PITY = 20;

async function performGachaPull(client, userId, featuredItem = null) {
  const pityCol = featuredItem ? "limited_pity" : "standard_pity";

  const userRow = await client.query(
    `SELECT ${pityCol}, limited_guaranteed FROM users WHERE id = $1 FOR UPDATE`,
    [userId],
  );
  let pity = userRow.rows[0][pityCol];
  let guaranteed = userRow.rows[0].limited_guaranteed;

  pity += 1;
  const isTopTier = pity >= HARD_PITY || Math.random() < 0.05;

  let pulledItem;
  let bannerResult = null;
  let isPityReward = false;

  if (isTopTier) {
    pity = 0;
    if (featuredItem) {
      const wasGuaranteed = guaranteed;
      const winLimited = guaranteed || Math.random() < 0.5;

      if (winLimited) {
        pulledItem = featuredItem;
        guaranteed = false;
        bannerResult = wasGuaranteed ? "limited_guaranteed" : "limited_win";
      } else {
        const ssrPool = COSMETIC_POOL.filter(
          (i) =>
            i.rarity === "SSR" && !i.shopOnly && !i.limited &&
            i.id !== featuredItem.id,
        );
        pulledItem = ssrPool[Math.floor(Math.random() * ssrPool.length)];
        guaranteed = true;
        bannerResult = "limited_lose";
        isPityReward = true;
      }
    } else {
      const ssrPool = COSMETIC_POOL.filter(
        (i) => i.rarity === "SSR" && !i.shopOnly && !i.limited,
      );
      pulledItem = ssrPool[Math.floor(Math.random() * ssrPool.length)];
      isPityReward = true;
    }
  } else {
    const subRoll = Math.random();
    const rarity = subRoll < 0.7 / 0.95 ? "R" : "SR";
    const pool_ = COSMETIC_POOL.filter(
      (i) => i.rarity === rarity && !i.shopOnly && !i.limited,
    );
    pulledItem = pool_[Math.floor(Math.random() * pool_.length)];
  }

  await client.query(
    `UPDATE users SET ${pityCol} = $1, limited_guaranteed = $2 WHERE id = $3`,
    [pity, guaranteed, userId],
  );

  const invCheck = await client.query(
    "SELECT * FROM inventory WHERE user_id = $1 AND item_id = $2 FOR UPDATE",
    [userId, pulledItem.id],
  );

  let isDuplicate = false;
  let shardsEarned = 0;

  if (invCheck.rows.length === 0) {
    await client.query(
      "INSERT INTO inventory (user_id, item_id) VALUES ($1, $2)",
      [userId, pulledItem.id],
    );
  } else {
    isDuplicate = true;
    const SHARD_RATES = { R: 5, SR: 15, SSR: 50 };
    shardsEarned = SHARD_RATES[pulledItem.rarity];

    await client.query("UPDATE users SET shards = COALESCE(shards, 0) + $1 WHERE id = $2", [
      shardsEarned,
      userId,
    ]);
  }

  const updatedUser = await client.query("SELECT * FROM users WHERE id = $1", [
    userId,
  ]);
  const inventoryResult = await client.query(
    "SELECT item_id FROM inventory WHERE user_id = $1",
    [userId],
  );

  return {
    user: {
      ...sanitizeUser(updatedUser.rows[0]),
      inventory: inventoryResult.rows.map((row) => row.item_id),
    },
    pulledItem,
    isDuplicate,
    shardsEarned,
    isTopTierPull: isTopTier,
    isPityReward,
    bannerResult,
  };
}

// FIX [LOW]: DB Transaction untuk Gacha Pull
app.post(
  "/api/gacha/pull",
  authenticateUser,
  gachaLimiter,
  async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const userId = req.userId;
      const bannerType =
        req.body?.bannerType === "limited" ? "limited" : "standard";

      const userCheck = await client.query(
        "SELECT gems FROM users WHERE id = $1 FOR UPDATE",
        [userId],
      );
      let featuredItem = null;
      if (bannerType === "limited") {
        const banner = await getActiveLimitedBanner(client, new Date());
        if (!banner) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "Tidak ada limited banner yang aktif." });
        }

        featuredItem = getFeaturedItem(banner.rate_up_item_id);
        if (!featuredItem) {
          await client.query("ROLLBACK");
          return res.status(503).json({ error: "Hadiah limited banner belum tersedia." });
        }
      }

      if (userCheck.rows[0].gems < 50) {
        await client.query("ROLLBACK");
        return res
          .status(400)
          .json({ error: "Not enough gems! Go do your habits! 😤" });
      }

      await client.query("UPDATE users SET gems = gems - 50 WHERE id = $1", [
        userId,
      ]);

      const result = await performGachaPull(client, userId, featuredItem);

      await client.query(
        `INSERT INTO gacha_history (user_id, item_id, item_name, rarity, banner_type)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          userId,
          result.pulledItem.id,
          result.pulledItem.name,
          result.pulledItem.rarity,
          bannerType,
        ],
      );

      result.user.newAchievements = await recordAchievements(client, userId);
      await client.query("COMMIT");
      res.json(result);
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err.message);
      res.status(500).json({ error: "Server error" });
    } finally {
      client.release();
    }
  },
);

app.get("/api/shop/items", authenticateUser, async (req, res) => {
  try {
    const userId = req.userId;
    const invResult = await pool.query(
      "SELECT item_id FROM inventory WHERE user_id = $1",
      [userId],
    );
    const ownedIds = invResult.rows.map((row) => row.item_id);

    const SHARD_PRICE = { R: 100, SR: 300, SSR: 800 };
    const SHOP_EXCLUSIVE_PRICE = { R: 150, SR: 450, SSR: 1200 };

    const shopItems = COSMETIC_POOL.filter(
      (item) => !ownedIds.includes(item.id) && !item.limited,
    ).map((item) => ({
      ...item,
      price: item.shopOnly
        ? SHOP_EXCLUSIVE_PRICE[item.rarity]
        : SHARD_PRICE[item.rarity],
    }));

    const userResult = await pool.query(
      "SELECT shards FROM users WHERE id = $1",
      [userId],
    );

    res.json({
      shards: userResult.rows[0].shards,
      items: shopItems,
      ticketPrice: TICKET_PRICE,
      shieldPrice: SHIELD_PRICE,
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// FIX [LOW]: DB Transaction untuk Redeem Item
app.post("/api/shop/redeem", authenticateUser, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { itemId } = req.body ?? {};
    const userId = req.userId;

    if (!itemId || typeof itemId !== "string") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "ID Item tidak valid." });
    }

    const item = COSMETIC_POOL.find((i) => i.id === itemId);
    if (!item || item.limited) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Item tidak tersedia di Shop." });
    }

    const checkOwn = await client.query(
      "SELECT * FROM inventory WHERE user_id = $1 AND item_id = $2 FOR UPDATE",
      [userId, itemId],
    );
    if (checkOwn.rows.length > 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Kamu sudah punya item ini!" });
    }

    const SHARD_PRICE = { R: 100, SR: 300, SSR: 800 };
    const SHOP_EXCLUSIVE_PRICE = { R: 150, SR: 450, SSR: 1200 };
    const price = item.shopOnly
      ? SHOP_EXCLUSIVE_PRICE[item.rarity]
      : SHARD_PRICE[item.rarity];

    const userCheck = await client.query(
      "SELECT shards FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    if (userCheck.rows[0].shards < price) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Shards tidak cukup!" });
    }

    await client.query("UPDATE users SET shards = shards - $1 WHERE id = $2", [
      price,
      userId,
    ]);
    await client.query(
      "INSERT INTO inventory (user_id, item_id) VALUES ($1, $2)",
      [userId, itemId],
    );

    const updatedUser = await client.query(
      "SELECT * FROM users WHERE id = $1",
      [userId],
    );
    const inventoryResult = await client.query(
      "SELECT item_id FROM inventory WHERE user_id = $1",
      [userId],
    );

    const newAchievements = await recordAchievements(client, userId);
    await client.query("COMMIT");

    res.json({
      user: {
        ...sanitizeUser(updatedUser.rows[0]),
        newAchievements,
        inventory: inventoryResult.rows.map((row) => row.item_id),
      },
      redeemedItem: item,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

const TICKET_PRICE = 60;

// FIX [LOW]: DB Transaction untuk Buy Ticket
app.post(
  ["/api/shop/buy-ticket", "/api/shop/use-ticket"],
  authenticateUser,
  gachaLimiter,
  async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const userId = req.userId;

      const free = /\/use-ticket\/?$/i.test(req.path);
      const payment = await client.query(free
        ? "UPDATE users SET boss_tickets=boss_tickets-1 WHERE id=$1 AND boss_tickets>0 RETURNING id"
        : "UPDATE users SET shards=shards-$2 WHERE id=$1 AND shards >= $2 RETURNING id",
        free ? [userId] : [userId, TICKET_PRICE]);
      if (!payment.rows.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: free ? "No tickets left." : "Not enough Shards!" });
      }

      const result = await performGachaPull(client, userId);

      await client.query(
        `INSERT INTO gacha_history (user_id, item_id, item_name, rarity, banner_type)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          userId,
          result.pulledItem.id,
          result.pulledItem.name,
          result.pulledItem.rarity,
          "ticket",
        ],
      );

      result.user.newAchievements = await recordAchievements(client, userId);
      await client.query("COMMIT");
      res.json(result);
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err.message);
      res.status(500).json({ error: "Server error" });
    } finally {
      client.release();
    }
  },
);

app.post("/api/habits/reorder", authenticateUser, async (req, res) => {
  const { habitIds, previousIds } = req.body ?? {};
  if (!Array.isArray(habitIds) || !habitIds.every(isGameId)) {
    return res.status(400).json({ error: "habitIds harus berupa array ID quest yang valid." });
  }

  const userId = req.userId;
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    await refreshQuestDay(client, userId);
    const current = await activeHabits(client, userId);
    const ids = habitIds.map(Number);
    const requested = new Set(ids);
    const stale = previousIds !== undefined && (!Array.isArray(previousIds) ||
      previousIds.length !== current.length || current.some((h, i) => h.id !== previousIds[i]));
    if (stale || requested.size !== ids.length || current.length !== ids.length ||
        current.some(h => !requested.has(h.id))) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Quest list changed. Please reorder again." });
    }
    await client.query(
      `UPDATE habits h SET sort_order = positions.ordinality - 1
       FROM unnest($2::int[]) WITH ORDINALITY AS positions(id, ordinality)
       WHERE h.user_id=$1 AND h.id=positions.id AND NOT h.archived`, [userId, ids],
    );
    const board = await boardSnapshot(client, userId);
    await client.query("COMMIT");
    res.json(board);
  } catch (err) {
    if (client) await client.query("ROLLBACK");
    console.error("Reorder habits error:", err.message);
    res.status(500).json({ error: "Server error saat reorder habits." });
  } finally {
    client?.release();
  }
});

const SHIELD_PRICE = 120;

// FIX [LOW]: DB Transaction untuk Buy Shield
app.post("/api/shop/buy-shield", authenticateUser, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userId = req.userId;

    const user = await refreshQuestDay(client, userId);
    if (!user) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }
    if (user.shards < SHIELD_PRICE) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Shards tidak cukup!" });
    }

    await client.query(
      "UPDATE users SET shards = shards - $1, streak_shield = COALESCE(streak_shield, 0) + 1 WHERE id = $2",
      [SHIELD_PRICE, userId],
    );

    const updatedUser = await client.query(
      "SELECT * FROM users WHERE id = $1",
      [userId],
    );
    const inventoryResult = await client.query(
      "SELECT item_id FROM inventory WHERE user_id = $1",
      [userId],
    );

    await client.query("COMMIT");

    res.json({
      user: {
        ...sanitizeUser(updatedUser.rows[0]),
        inventory: inventoryResult.rows.map((row) => row.item_id),
      },
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
});

// ==========================================
// SERVER INITIALIZATION
// ==========================================
if (process.env.NODE_ENV !== "production" || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
