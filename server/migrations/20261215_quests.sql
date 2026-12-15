BEGIN;

ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS weekdays integer[]
  NOT NULL DEFAULT '{1,2,3,4,5,6,7}'
  CHECK (cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ ARRAY[1,2,3,4,5,6,7]);

CREATE TABLE IF NOT EXISTS public.quest_bonuses (
  user_id integer REFERENCES public.users(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  mission text NOT NULL,
  PRIMARY KEY (user_id, period_start, mission)
);

CREATE TABLE IF NOT EXISTS public.quest_push (
  endpoint text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  keys jsonb NOT NULL,
  preferences jsonb NOT NULL,
  last_sent jsonb NOT NULL DEFAULT '{}'
);

ALTER TABLE public.quest_bonuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_push ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quest_bonuses, public.quest_push FROM PUBLIC, anon, authenticated;
COMMIT;
