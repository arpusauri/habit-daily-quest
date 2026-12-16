BEGIN;

-- NULL preserves the existing fixed-weekday behavior for every legacy quest.
ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS weekly_start date;

CREATE TABLE IF NOT EXISTS public.weekly_targets (
  habit_id integer REFERENCES public.habits(id) ON DELETE CASCADE,
  monday date NOT NULL CHECK (extract(isodow FROM monday) = 1),
  target integer NOT NULL CHECK (target BETWEEN 1 AND 7),
  PRIMARY KEY (habit_id, monday)
);
ALTER TABLE public.weekly_targets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_targets FROM PUBLIC, anon, authenticated;

-- The caller supplies the game day so the board, push job and tests use one clock.
CREATE OR REPLACE FUNCTION public.weekly_goal(quest integer, game_date date)
RETURNS TABLE(target integer, days integer[])
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
  WITH calendar AS (SELECT date_trunc('week',game_date)::date AS start_day)
  SELECT t.target, ARRAY(
    SELECT extract(isodow FROM c.game_day)::int FROM habit_completions c
    WHERE c.habit_id=quest AND c.game_day BETWEEN start_day AND game_date
    ORDER BY c.game_day
  )
  FROM weekly_targets t CROSS JOIN calendar
  WHERE t.habit_id=quest AND t.monday<=start_day
  ORDER BY t.monday DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.weekly_goal(integer,date) FROM PUBLIC, anon, authenticated;

COMMIT;
