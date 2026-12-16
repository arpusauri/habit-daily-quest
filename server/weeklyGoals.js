function validTarget(value) {
  return Number.isInteger(value) && value >= 1 && value <= 7;
}

async function setTarget(db, id, target, nextWeek) {
  await db.query(`INSERT INTO weekly_targets(habit_id,monday,target)
    VALUES ($1,date_trunc('week',CURRENT_DATE)::date + $2::int,$3)
    ON CONFLICT (habit_id,monday) DO UPDATE SET target=EXCLUDED.target`,
  [id, nextWeek ? 7 : 0, target]);
}

// Evaluate one row per calendar week, including weeks with zero activity.
// An unfinished partial week never breaks a streak. A met goal always counts.
async function attachWeeklyGoals(db, habits, includeHistory = false) {
  const byId = new Map(habits.filter(h => h.weekly_start).map(h => [h.id, h]));
  if (!byId.size) return habits;
  const { rows } = await db.query(`
    WITH weeks AS (
      SELECT h.id, h.weekly_start, date_trunc('week',CURRENT_DATE)::date - n*7 AS monday
      FROM habits h CROSS JOIN LATERAL generate_series(0,
        (date_trunc('week',CURRENT_DATE)::date - date_trunc('week',h.weekly_start)::date)/7) n
      WHERE h.id=ANY($1::int[])
    )
    SELECT w.id, monday::text AS week, g.target, g.days, monday+7>CURRENT_DATE AS current_week,
      (SELECT t.target FROM weekly_targets t WHERE t.habit_id=w.id AND t.monday=w.monday+7) AS upcoming,
      w.weekly_start>w.monday OR
        (SELECT cardinality(s.weekdays)=0 FROM habit_schedules s
          WHERE s.habit_id=w.id AND s.since<=w.monday ORDER BY s.since DESC LIMIT 1) OR
        EXISTS (SELECT 1 FROM habit_schedules s WHERE s.habit_id=w.id AND cardinality(s.weekdays)=0
          AND s.since BETWEEN w.monday AND w.monday+6) AS partial
    FROM weeks w CROSS JOIN LATERAL weekly_goal(w.id,least(w.monday+6,CURRENT_DATE)) g
    ORDER BY w.id,w.monday`, [[...byId.keys()]]);
  for (const row of rows) {
    const h = byId.get(row.id);
    const goal = h.weekly ??= { streak: 0, best: 0, successes: 0, attempts: 0 };
    const met = row.days.length >= row.target;
    if (met) {
      goal.successes++;
      goal.attempts++;
      goal.best = Math.max(goal.best, ++goal.streak);
    } else if (!row.current_week && !row.partial) {
      goal.attempts++;
      goal.streak = 0;
    }
    if (includeHistory) {
      (goal.history ??= []).push({
        week: row.week, target: row.target, count: row.days.length,
        status: met ? "Met" : row.current_week && !h.archived ? "In progress" : row.partial ? "Paused" : "Missed",
      });
    }
    if (row.current_week) {
      Object.assign(goal, { week: row.week, target: row.target, days: row.days, met,
        nextTarget: row.upcoming === row.target ? null : row.upcoming });
    }
  }
  return habits;
}

module.exports = { validTarget, setTarget, attachWeeklyGoals };
