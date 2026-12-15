BEGIN;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS boss_tickets integer NOT NULL DEFAULT 0 CHECK (boss_tickets >= 0);
CREATE TABLE IF NOT EXISTS public.weekly_boss (
  user_id integer REFERENCES public.users(id) ON DELETE CASCADE,
  monday date NOT NULL,
  hp integer NOT NULL CHECK (hp > 0),
  damage numeric(12,2) NOT NULL CHECK (damage BETWEEN 0 AND hp),
  claimed boolean NOT NULL DEFAULT false CHECK (NOT claimed OR damage = hp),
  PRIMARY KEY (user_id, monday)
);
ALTER TABLE public.weekly_boss ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_boss FROM PUBLIC, anon, authenticated;

INSERT INTO public.achievement_definitions (stat,goal,gems,shards) VALUES
  ('bossWins',1,10,0), ('bossWins',10,10,0), ('bossRun',4,10,0), ('bossDamage',10000,0,10)
ON CONFLICT DO NOTHING;

-- Consecutive wins have the same date after subtracting their week index.
CREATE OR REPLACE FUNCTION public.boss_stats(player integer)
RETURNS TABLE ("bossWins" integer, "bossRun" integer, "bossDamage" integer)
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  WITH wins AS (
    SELECT monday - 7 * row_number() OVER (ORDER BY monday)::int AS series
    FROM public.weekly_boss WHERE user_id = player AND damage = hp
  )
  SELECT (SELECT count(*)::int FROM wins),
    COALESCE((SELECT count(*)::int FROM wins GROUP BY series ORDER BY count(*) DESC LIMIT 1),0),
    floor(COALESCE(sum(damage),0))::int FROM public.weekly_boss WHERE user_id = player;
$$;
REVOKE ALL ON FUNCTION public.boss_stats(integer) FROM PUBLIC, anon, authenticated;
COMMIT;
