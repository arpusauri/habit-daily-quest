-- Run once before deploying the API. Existing progress earns badges without
-- inventing historical unlock dates or automatically crediting currency.
BEGIN;

CREATE TABLE IF NOT EXISTS public.achievement_definitions (
  stat text NOT NULL,
  goal integer NOT NULL CHECK (goal > 0),
  id text GENERATED ALWAYS AS (stat || '_' || goal::text) STORED PRIMARY KEY,
  gems integer NOT NULL DEFAULT 0 CHECK (gems >= 0),
  shards integer NOT NULL DEFAULT 0 CHECK (shards >= 0)
);

INSERT INTO public.achievement_definitions (stat, goal, gems, shards) VALUES
  ('totalQuestsCompleted', 1, 10, 0), ('totalQuestsCompleted', 25, 10, 0),
  ('totalQuestsCompleted', 100, 10, 0), ('totalQuestsCompleted', 500, 10, 0),
  ('activeDays', 7, 10, 0), ('activeDays', 30, 10, 0), ('activeDays', 100, 10, 0),
  ('level', 5, 10, 0), ('level', 10, 10, 0), ('level', 25, 10, 0),
  ('totalPulls', 1, 0, 10), ('totalPulls', 20, 0, 10), ('totalPulls', 100, 0, 10),
  ('cosmeticsCount', 1, 0, 10), ('cosmeticsCount', 5, 0, 10), ('cosmeticsCount', 10, 0, 10)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.player_achievements (
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  achievement_id text NOT NULL REFERENCES public.achievement_definitions(id),
  unlocked_at timestamptz,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  PRIMARY KEY (user_id, achievement_id)
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS equipped_badge text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_owned_badge'
                 AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_owned_badge
      FOREIGN KEY (id, equipped_badge)
      REFERENCES public.player_achievements(user_id, achievement_id);
  END IF;
END $$;

ALTER TABLE public.player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievement_definitions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_achievements, public.achievement_definitions FROM PUBLIC, anon, authenticated;

-- NULL is used only by the migration to backfill all players in one pass.
CREATE OR REPLACE FUNCTION public.record_achievements(player_id integer)
RETURNS TABLE (id text, "unlockedAt" timestamptz, gems integer, shards integer)
LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
  WITH activity AS (
    SELECT user_id, sum(completed_count) AS quests,
           count(*) FILTER (WHERE completed_count > 0) AS days
    FROM public.daily_activity
    WHERE player_id IS NULL OR user_id = player_id::text
    GROUP BY user_id
  ), pulls AS (
    SELECT user_id, count(*) AS total FROM public.gacha_history
    WHERE player_id IS NULL OR user_id = player_id GROUP BY user_id
  ), items AS (
    SELECT user_id, count(DISTINCT item_id) AS total FROM public.inventory
    WHERE player_id IS NULL OR user_id = player_id GROUP BY user_id
  ), inserted AS (
    INSERT INTO public.player_achievements (user_id, achievement_id, unlocked_at)
    SELECT u.id, d.id, CASE WHEN player_id IS NOT NULL THEN now() END
    FROM public.users u
    LEFT JOIN activity a ON a.user_id = u.id::text
    LEFT JOIN pulls p ON p.user_id = u.id
    LEFT JOIN items i ON i.user_id = u.id
    CROSS JOIN public.achievement_definitions d
    WHERE (player_id IS NULL OR u.id = player_id)
      AND d.goal <= CASE d.stat
        WHEN 'totalQuestsCompleted' THEN a.quests
        WHEN 'activeDays' THEN a.days
        WHEN 'level' THEN u.level
        WHEN 'totalPulls' THEN p.total
        WHEN 'cosmeticsCount' THEN i.total
      END
    ON CONFLICT DO NOTHING
    RETURNING achievement_id, unlocked_at
  )
  SELECT d.id, i.unlocked_at, d.gems, d.shards FROM inserted i
  JOIN public.achievement_definitions d ON d.id = i.achievement_id;
$$;

REVOKE ALL ON FUNCTION public.record_achievements(integer) FROM PUBLIC, anon, authenticated;
SELECT count(*) AS backfilled FROM public.record_achievements(NULL);
COMMIT;
