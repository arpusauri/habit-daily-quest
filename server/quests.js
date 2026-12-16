const { monthlyProgress } = require("./monthly");
const allDays = [1, 2, 3, 4, 5, 6, 7];
function validDays(days) {
  return Array.isArray(days) && days.length > 0 && days.length <= 7 &&
    new Set(days).size === days.length && days.every(day => allDays.includes(day));
}

// Rank distinct missed dates across all quests so a shield covers the whole day.
// The last missed date for each quest determines whether its streak survives.
function missedQuests(playerOnly) {
  return `WITH missed_dates AS (
    SELECT h.id, h.user_id, dense_rank() OVER (
      PARTITION BY h.user_id ORDER BY CURRENT_DATE - d.offset_days
    ) AS shield_number
    FROM habits h JOIN users u ON u.id = h.user_id
    CROSS JOIN LATERAL generate_series(1, CURRENT_DATE - GREATEST(
      h.completed_at::date + 1,
      h.resumed_on,
      CASE WHEN u.last_reset ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
             AND LEFT(u.last_reset, 4) <> '0000' THEN
        (LEFT(u.last_reset, 7) || '-01')::date + (RIGHT(u.last_reset, 2)::int - 1)
      END
    )) d(offset_days)
    WHERE NOT h.archived AND h.weekly_start IS NULL AND h.streak > 0 AND h.completed_at IS NOT NULL
      ${playerOnly ? "AND u.id = $1" : ""}
      AND EXTRACT(ISODOW FROM CURRENT_DATE - d.offset_days)::int = ANY(h.weekdays)
  ), quests AS (
    SELECT h.id, h.user_id, h.streak, COALESCE(MAX(m.shield_number), 0) AS missed_days
    FROM habits h LEFT JOIN missed_dates m ON m.id = h.id
    WHERE NOT h.archived ${playerOnly ? "AND h.user_id = $1" : ""}
    GROUP BY h.id, h.user_id, h.streak
  )`;
}

async function progress(db, userId, award = false, allowPerfect = true) {
  const { rows: [stats] } = await db.query(`
    WITH calendar AS (
      SELECT CURRENT_DATE AS today, EXTRACT(ISODOW FROM CURRENT_DATE)::int AS weekday,
             date_trunc('week', CURRENT_DATE)::date AS monday,
             date_trunc('month', CURRENT_DATE)::date AS month_start
    )
    SELECT weekday, today::text, monday::text, current_setting('TimeZone') AS zone,
      (month_start + interval '1 month')::date::text AS resets,
      ARRAY(SELECT DISTINCT extract(day FROM activity_date)::int FROM daily_activity
        WHERE user_id = ($1::int)::text AND completed_count > 0
          AND activity_date BETWEEN month_start AND today ORDER BY 1) AS active_dates,
      ARRAY(SELECT period_start::text FROM quest_bonuses
        WHERE user_id=$1 AND mission='consistency') AS claim_dates,
      (SELECT count(*)::int FROM habits WHERE user_id = $1 AND NOT archived AND weekly_start IS NULL AND weekday = ANY(weekdays)) AS due,
      (SELECT count(*)::int FROM habits WHERE user_id = $1 AND NOT archived AND weekly_start IS NULL AND weekday = ANY(weekdays)
        AND completed_at::date = today) AS done,
      (SELECT COALESCE(sum(completed_count),0)::int FROM daily_activity
        WHERE user_id = ($1::int)::text AND activity_date BETWEEN monday AND today) AS total,
      (SELECT count(*)::int FROM daily_activity WHERE user_id = ($1::int)::text
        AND completed_count > 0 AND activity_date BETWEEN monday AND today) AS active,
      ARRAY(SELECT mission FROM quest_bonuses WHERE user_id = $1 AND period_start =
         CASE WHEN mission = 'perfect' THEN today ELSE monday END) AS paid,
      (SELECT count(*)::int FROM quest_bonuses WHERE user_id = $1 AND mission = 'perfect'
         AND period_start BETWEEN monday AND today) AS perfect
    FROM calendar`, [userId]);

  const { weekday, today, monday, zone, due, done, paid } = stats;
  const perfect = { id: "perfect", name: "Perfect Day", count: done, goal: due, gems: 10 };
  const earnedToday = award && allowPerfect && due > 0 && done === due && !paid.includes("perfect");
  const weekly = [
    { id: "quests", name: "Clear 10 quests", count: stats.total, goal: 10, gems: 30 },
    { id: "active", name: "Play on 4 days", count: stats.active, goal: 4, gems: 25 },
    { id: "days", name: "Earn 3 Perfect Days", count: stats.perfect + Number(earnedToday), goal: 3, gems: 40 },
  ];
  const bonuses = [];
  for (const mission of [perfect, ...weekly]) {
    mission.paid = paid.includes(mission.id);
    if (!award || (mission === perfect && !allowPerfect) || mission.paid || !mission.goal || mission.count < mission.goal) continue;
    const result = await db.query(
      "INSERT INTO quest_bonuses (user_id, period_start, mission) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING mission",
      [userId, mission === perfect ? today : monday, mission.id],
    );
    mission.paid = true;
    if (result.rows.length) bonuses.push(mission);
  }
  return { today, weekday, zone, perfect, weekly, bonuses, monthly: monthlyProgress(stats) };
}

module.exports = { validDays, allDays, missedQuests, progress };
