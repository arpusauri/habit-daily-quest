const rotation = [
  ["Verdant Slime King", "Nature"], ["Infernal Knight", "Fire"],
  ["Frostbound Dragon", "Ice"], ["Shadow Monarch", "Darkness"],
];
const rewards = { gems: 150, shards: 50, tickets: 1 };

function bossInfo(index) {
  const [name, element] = rotation[index];
  return { name, element, badgeId: "boss" + element + "_1" };
}

// Give an unequipped player room to miss a day. Count only weekly goals
// reachable from the remaining schedule, without relying on streaks or crits.
function targetHp(quests, days, paid, activeDays = days) {
  const missions = Number(quests >= 10 && !paid.includes("quests")) +
    Number(activeDays >= 4 && !paid.includes("active")) + Number(days >= 3 && !paid.includes("days"));
  return Math.ceil((10 * quests + 25 * days + 30 * missions) * 0.8);
}

async function bossHistory(db, userId) {
  const { rows } = await db.query(`SELECT monday::text AS week, boss_index(monday) AS idx,
      hp, damage, claimed FROM weekly_boss
    WHERE user_id=$1 AND monday < date_trunc('week', CURRENT_DATE)::date
    ORDER BY monday DESC LIMIT 12`, [userId]);
  return rows.map(({ idx, damage, ...battle }) => ({
    ...bossInfo(idx), ...battle, damage: Number(damage),
  }));
}

// Called under the player's row lock. Preview until the first completion,
// then keep the original target even when the player edits their schedule.
async function weeklyBoss(db, user, bonus, hit) {
  const { rows: [state] } = await db.query(`
    WITH calendar AS (SELECT date_trunc('week', CURRENT_DATE)::date AS start_day),
    schedule AS (
      SELECT count(*)::int AS quests, count(DISTINCT d)::int AS days
      FROM habits CROSS JOIN LATERAL unnest(weekdays) AS d
      WHERE user_id=$1 AND NOT archived AND weekly_start IS NULL AND d >= extract(isodow FROM CURRENT_DATE)
    ), flexible AS (
      -- The first hit was recorded just before this query. Include it in the locked HP.
      SELECT coalesce(sum(least(8-extract(isodow FROM CURRENT_DATE)::int,
        g.target-cardinality(g.days)+CASE WHEN h.id=$2 THEN 1 ELSE 0 END)),0)::int AS extra
      FROM habits h CROSS JOIN LATERAL weekly_goal(h.id,CURRENT_DATE) g
      WHERE h.user_id=$1 AND NOT h.archived AND h.weekly_start IS NOT NULL
    )
    SELECT start_day::text AS week, (start_day+7)::timestamptz AS deadline,
      boss_index(start_day) AS boss, boss_index(start_day+7) AS next_boss, (start_day+7)::text AS next_week,
      b.hp, days, ARRAY(SELECT mission FROM quest_bonuses
        WHERE user_id=$1 AND period_start=start_day) AS paid,
      COALESCE(b.damage,0) AS damage, b.claimed, quests+extra AS quests,
      least(days+extra,8-extract(isodow FROM CURRENT_DATE)::int) AS active_days
    FROM calendar CROSS JOIN schedule CROSS JOIN flexible LEFT JOIN weekly_boss b
      ON b.user_id=$1 AND b.monday=start_day`, [user.id, hit?.habitId ?? null]);
  const { week, deadline, claimed } = state;
  // progress() has already inserted the bonuses from this hit.
  const paidBefore = state.paid.filter(id => !hit?.bonuses.some(b => b.id === id));
  const hp = state.hp ?? targetHp(state.quests, state.days, paidBefore, state.active_days);
  let damage = Number(state.damage);
  let strike;
  if (hit && damage < hp) {
    const base = 10 + (hit.streak > 0 && hit.streak % 7 === 0 ? 20 : 0) +
      hit.bonuses.reduce((sum, b) => sum + (b.id === "perfect" ? 25 : 30), 0);
    const critical = Math.random() < 0.1;
    const amount = Math.min(hp - damage, base * (critical ? 2 : 1) * (100 + bonus) / 100);
    damage = Math.round((damage + amount) * 100) / 100;
    strike = { critical, amount: Number(amount.toFixed(2)) };
    await db.query(`INSERT INTO weekly_boss(user_id,monday,hp,damage) VALUES ($1,$2,$3,$4)
      ON CONFLICT (user_id,monday) DO UPDATE SET damage=EXCLUDED.damage`, [user.id, week, hp, damage]);
  }
  return { week, deadline, ...bossInfo(state.boss), hp: hp || null,
    next: { ...bossInfo(state.next_boss), week: state.next_week },
    damage, claimed: !!claimed, strike, rewards };
}

async function unlockBossBadges(db, userId, stats, boss) {
  const { rows } = await db.query(`WITH earned AS (
    INSERT INTO player_achievements(user_id, achievement_id, unlocked_at)
    SELECT $1, id, now() FROM achievement_definitions
    WHERE goal <= CASE stat WHEN 'bossWins' THEN $2::int WHEN 'bossRun' THEN $3::int
      WHEN 'bossDamage' THEN $4::int END OR id=$5
    ON CONFLICT DO NOTHING RETURNING achievement_id, unlocked_at
  ) SELECT id, unlocked_at AS "unlockedAt", gems, shards FROM earned
    JOIN achievement_definitions ON id=achievement_id`,
    [userId, stats.bossWins, stats.bossRun, stats.bossDamage, boss.damage === boss.hp ? boss.badgeId : null]);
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

module.exports = { weeklyBoss, unlockBossBadges, claimBoss, bossHistory, targetHp };
