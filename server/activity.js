const { attachWeeklyGoals } = require("./weeklyGoals");
const { goal, rewards } = require("./monthly");
const categories = new Set(["General", "Health", "Study", "Work", "Fitness", "Personal"]);

// One snapshot per game day. Empty weekdays mark the beginning of an archive.
async function recordSchedule(db, habit) {
  await db.query(`INSERT INTO habit_schedules(habit_id,since,weekdays)
    VALUES ($1,CURRENT_DATE,$2) ON CONFLICT (habit_id,since)
    DO UPDATE SET weekdays=EXCLUDED.weekdays`, [habit.id, habit.archived ? [] : habit.weekdays]);
}

async function readActivity(db, player) {
  const { rows: [report] } = await db.query(`
    WITH victories AS (
      -- Older wins predate the social log and only have a week start.
      SELECT coalesce(min(s.game_day), b.monday) AS won
      FROM weekly_boss b LEFT JOIN social_completions s
        ON s.player_id=b.user_id AND s.boss_name IS NOT NULL
        AND s.game_day BETWEEN b.monday AND b.monday+6
      WHERE b.user_id=$1 AND b.damage=b.hp AND b.monday<=CURRENT_DATE
      GROUP BY b.monday
    ), monthly_wins AS (
      SELECT to_char(won,'YYYY-MM') AS month, count(*)::int AS wins
      FROM victories WHERE won<=CURRENT_DATE GROUP BY 1
    )
    SELECT CURRENT_DATE::text AS today, current_setting('TimeZone') AS zone,
      COALESCE((SELECT json_object_agg(month,wins) FROM monthly_wins),'{}') AS victories,
      COALESCE((SELECT json_agg(json_build_object('date',activity_date::text,
          'count',COALESCE(completed_count,0)) ORDER BY activity_date)
        FROM daily_activity WHERE user_id=($1::int)::text AND activity_date<=CURRENT_DATE),'[]') AS totals,
      COALESCE((SELECT json_agg(json_build_object(
        'id',h.id,'weekly_start',h.weekly_start,'name',h.name,'category',h.category,'archived',h.archived,
        'streak',coalesce(h.streak,0),'best',greatest(h.best_streak,h.streak),
        'schedules',COALESCE((SELECT json_agg(json_build_object('since',since::text,
          'days',weekdays) ORDER BY since) FROM habit_schedules WHERE habit_id=h.id),'[]'),
        'clears',COALESCE((SELECT json_agg(game_day::text ORDER BY game_day)
          FROM habit_completions WHERE habit_id=h.id AND game_day<=CURRENT_DATE),'[]')
      ) ORDER BY h.archived,h.sort_order,h.id) FROM habits h WHERE h.user_id=$1),'[]') AS habits`,
    [player]);
  await attachWeeklyGoals(db, report.habits, true);
  report.challenge = { goal, rewards };
  return report;
}

module.exports = { categories, recordSchedule, readActivity };
