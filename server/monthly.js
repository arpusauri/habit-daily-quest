const goal = 15;
// A consistency claim permanently unlocks its calendar month's skin.
// Keep these month-to-skin mappings stable for existing owners.
const rewards = [
  { id: "polar", species: "ripple", name: "Polar Ripple" },
  { id: "rose", species: "ember", name: "Rose Ember" },
  { id: "clover", species: "sprig", name: "Clover Sprig" },
  { id: "rain", species: "ripple", name: "Raincloud Ripple" },
  { id: "blossom", species: "sprig", name: "Blossom Sprig" },
  { id: "sun", species: "ember", name: "Sunburst Ember" },
  { id: "coral", species: "ripple", name: "Coral Ripple" },
  { id: "dusk", species: "ember", name: "Dusk Ember" },
  { id: "maple", species: "sprig", name: "Maple Sprig" },
  { id: "phantom", species: "ember", name: "Phantom Ember" },
  { id: "storm", species: "ripple", name: "Storm Ripple" },
  { id: "frostleaf", species: "sprig", name: "Frostleaf Sprig" },
];

function monthlyProgress({ today, active_dates, claim_dates, resets }) {
  const month = today.slice(0, 7);
  const owned = new Set(claim_dates.map(date => Number(date.slice(5, 7))));
  return {
    month, goal, resets, activeDays: active_dates,
    reward: rewards[Number(month.slice(5)) - 1],
    claimed: claim_dates.includes(month + "-01"),
    skins: rewards.filter((_, i) => owned.has(i + 1)),
  };
}

async function claimMonthly(db, userId, month) {
  // Validate the displayed month, activity and claim in one database statement.
  const result = await db.query(`
    WITH calendar AS (SELECT date_trunc('month', CURRENT_DATE)::date AS start_day)
    INSERT INTO quest_bonuses (user_id, period_start, mission)
    SELECT $1::int, start_day, 'consistency' FROM calendar
    WHERE to_char(start_day,'YYYY-MM') = $2
      AND (SELECT count(DISTINCT activity_date) FROM daily_activity
        WHERE user_id = ($1::int)::text AND completed_count > 0
          AND activity_date BETWEEN start_day AND CURRENT_DATE) >= $3
    ON CONFLICT DO NOTHING RETURNING user_id`, [userId, month, goal]);
  return result.rows.length > 0;
}

async function ownsSkin(db, userId, species, skin) {
  const month = rewards.findIndex(r => r.id === skin && r.species === species) + 1;
  if (!month) return false;
  const result = await db.query(`SELECT 1 FROM quest_bonuses
    WHERE user_id=$1 AND mission='consistency' AND extract(month FROM period_start)=$2
    LIMIT 1`, [userId, month]);
  return result.rows.length > 0;
}

module.exports = { monthlyProgress, claimMonthly, ownsSkin, goal, rewards };
