-- Apply after 20261215_boss.sql. The rotation starts on Monday 14 December 2026.
BEGIN;
CREATE OR REPLACE FUNCTION public.boss_index(week_start date)
RETURNS integer LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT (((week_start - DATE '2026-12-14') / 7) % 4 + 4) % 4;
$$;

INSERT INTO public.achievement_definitions (stat, goal, gems, shards) VALUES
  ('bossNature',1,0,10), ('bossFire',1,0,10), ('bossIce',1,0,10), ('bossDarkness',1,0,10)
ON CONFLICT DO NOTHING;

-- Historical wins qualify even if the weekly currency expired.
INSERT INTO public.player_achievements (user_id, achievement_id)
SELECT DISTINCT user_id,
  (ARRAY['bossNature_1','bossFire_1','bossIce_1','bossDarkness_1'])[public.boss_index(monday)+1]
FROM public.weekly_boss WHERE hp = damage
ON CONFLICT DO NOTHING;
COMMIT;
