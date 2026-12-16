// The same catalog drives the editor's lock hints and the server's save checks.
// An omitted selection follows the player's inventory equipment.
const profileOptions = {
  avatar: [
    { id: "fox", label: "Fox" },
    { id: "frog", label: "Frog" },
    { id: "cat", label: "Cat" },
    { id: "owl", label: "Night owl", level: 5 },
    { id: "bunny", label: "Rose bunny", item: "r_pink" },
    { id: "bot", label: "Circuit bot", item: "ssr_matrix" },
    { id: "lion", label: "Lion", level: 50 },
  ],
  banner: [
    { id: "meadow", label: "Meadow" },
    { id: "sunset", label: "Sunset" },
    { id: "summit", label: "Summit", level: 10 },
    { id: "moon", label: "Moonrise", item: "sr_dark" },
    { id: "stars", label: "Starfall", item: "ssr_starforge" },
    { id: "aurora", label: "Northern lights", item: "shop_aurora" },
  ],
  title: [
    { id: "Trailblazer", achievement: "totalQuestsCompleted_1" },
    { id: "The Disciplined", achievement: "activeDays_30" },
    { id: "Lucky One", achievement: "totalPulls_20" },
    { id: "The Archivist", achievement: "cosmeticsCount_5" },
    { id: "Quest Legend", achievement: "totalQuestsCompleted_500" },
    { id: "The Unstoppable", achievement: "level_25" },
  ],
};

function validDraft(profile, pins) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return false;
  if (!Array.isArray(pins) || pins.length > 3 || new Set(pins).size !== pins.length ||
      pins.some(id => typeof id !== "string" || !/^[a-zA-Z]+_[0-9]{1,9}$/.test(id))) return false;
  return Object.entries(profile).every(([key, value]) => {
    if (typeof value !== "string") return false;
    if (key === "bio") return Array.from(value).length <= 100 &&
      !/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(value);
    return Object.hasOwn(profileOptions, key) && profileOptions[key].some(option => option.id === value);
  });
}

async function saveProfile(pool, req, res) {
  const { profile, pins } = req.body ?? {};
  if (!validDraft(profile, pins)) return res.status(400).json({ error: "Invalid profile settings." });
  const selected = Object.entries(profileOptions)
    .map(([key, options]) => options.find(option => option.id === profile[key]))
    .filter(Boolean);
  const items = selected.map(option => option.item).filter(Boolean);
  const achievements = [...pins, ...selected.map(option => option.achievement).filter(Boolean)];
  const level = Math.max(1, ...selected.map(option => option.level || 1));
  if (profile.bio !== undefined) profile.bio = profile.bio.trim();

  // Only persist selections backed by this account's inventory and achievements.
  const result = await pool.query(
    `UPDATE public.users u SET profile = $2::jsonb ||
       CASE WHEN profile ? 'companion' THEN jsonb_build_object('companion', profile->'companion') ELSE '{}'::jsonb END,
       equipped_badge = $3, badge_two = $4, badge_three = $5
     WHERE u.id = $1 AND COALESCE(u.level, 1) >= $6
       AND $7::text[] <@ ARRAY(SELECT item_id::text FROM public.inventory WHERE user_id = u.id)
       AND $8::text[] <@ ARRAY(SELECT achievement_id FROM public.player_achievements WHERE user_id = u.id)
     RETURNING profile, equipped_badge, badge_two, badge_three`,
    [req.userId, JSON.stringify(profile), pins[0] ?? null, pins[1] ?? null, pins[2] ?? null,
      level, items, achievements],
  );
  if (!result.rows.length) return res.status(403).json({ error: "Unlock these items or achievements before saving." });
  res.json(result.rows[0]);
}

module.exports = { profileOptions, saveProfile };
