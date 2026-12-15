const rotation = [
  ["Verdant Slime King", "Nature"], ["Infernal Knight", "Fire"],
  ["Frostbound Dragon", "Ice"], ["Shadow Monarch", "Darkness"],
];
const rewards = { gems: 150, shards: 50, tickets: 1 };

// Called under the player's row lock. Preview until the first completion,
// then keep the original target even when the player edits their schedule.
async function weeklyBoss(db, user, bonus, hit) {
  const { rows: [state] } = await db.query(`
    WITH calendar AS (SELECT date_trunc('week', CURRENT_DATE)::date AS start_day),
    schedule AS (
      SELECT count(*)::int AS quests, count(DISTINCT d)::int AS days
      FROM habits CROSS JOIN LATERAL unnest(weekdays) AS d
      WHERE user_id=$1 AND d >= extract(isodow FROM CURRENT_DATE)
    )
    SELECT start_day::text AS week, (start_day+7)::timestamptz AS deadline,
      ((start_day - DATE '2026-12-14') / 7 % 4 + 4) % 4 AS boss,
      COALESCE(b.hp, greatest(1, ceil((10*quests + 25*days)*0.7)::int)) AS hp,
      COALESCE(b.damage,0) AS damage, b.claimed, quests
    FROM calendar CROSS JOIN schedule LEFT JOIN weekly_boss b
      ON b.user_id=$1 AND b.monday=start_day`, [user.id]);
  const [name, element] = rotation[state.boss];
  const { week, deadline, hp, claimed } = state;
  let damage = Number(state.damage);
  let strike;
  if (hit && damage < hp) {
    const base = 10 + (hit.streak % 7 === 0 ? 20 : 0) +
      hit.bonuses.reduce((sum, b) => sum + (b.id === "perfect" ? 25 : 30), 0);
    const critical = Math.random() < 0.1;
    const amount = Math.min(hp - damage, base * (critical ? 2 : 1) * (100 + bonus) / 100);
    damage = Math.round((damage + amount) * 100) / 100;
    strike = { critical, amount: Number(amount.toFixed(2)) };
    await db.query(`INSERT INTO weekly_boss(user_id,monday,hp,damage) VALUES ($1,$2,$3,$4)
      ON CONFLICT (user_id,monday) DO UPDATE SET damage=EXCLUDED.damage`, [user.id, week, hp, damage]);
  }
  return { week, deadline, name, element, hp: state.quests || damage ? hp : null,
    damage, claimed: !!claimed, strike, rewards };
}

async function unlockBossBadges(db, userId, stats) {
  const { rows } = await db.query(`WITH earned AS (
    INSERT INTO player_achievements(user_id, achievement_id, unlocked_at)
    SELECT $1, id, now() FROM achievement_definitions
    WHERE goal <= CASE stat WHEN 'bossWins' THEN $2::int WHEN 'bossRun' THEN $3::int
      WHEN 'bossDamage' THEN $4::int END
    ON CONFLICT DO NOTHING RETURNING achievement_id, unlocked_at
  ) SELECT id, unlocked_at AS "unlockedAt", gems, shards FROM earned
    JOIN achievement_definitions ON id=achievement_id`,
    [userId, stats.bossWins, stats.bossRun, stats.bossDamage]);
  return rows;
}

async function claimBoss(pool, userId, week) {
  const { rows } = await pool.query(`WITH won AS (
    UPDATE weekly_boss SET claimed=true WHERE user_id=$1 AND monday::text=$2
      AND monday=date_trunc('week',CURRENT_DATE)::date AND damage=hp AND NOT claimed
    RETURNING user_id
  ) UPDATE users SET gems=COALESCE(gems,0)+$3, shards=COALESCE(shards,0)+$4,
    boss_tickets=boss_tickets+$5 FROM won WHERE id=won.user_id
    RETURNING id, gems, shards, boss_tickets`, [userId, week, rewards.gems, rewards.shards, rewards.tickets]);
  return rows[0];
}

module.exports = { weeklyBoss, unlockBossBadges, claimBoss };
