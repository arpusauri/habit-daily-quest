BEGIN;

ALTER TABLE public.habits
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'General'
    CHECK (category IN ('General','Health','Study','Work','Fitness','Personal')),
  ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resumed_on date,
  ADD COLUMN IF NOT EXISTS best_streak integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.habit_schedules (
  habit_id integer REFERENCES public.habits(id) ON DELETE CASCADE,
  since date NOT NULL,
  weekdays integer[] NOT NULL,
  PRIMARY KEY (habit_id, since)
);
CREATE TABLE IF NOT EXISTS public.habit_completions (
  habit_id integer REFERENCES public.habits(id) ON DELETE CASCADE,
  game_day date NOT NULL,
  cleared_at timestamptz NOT NULL,
  PRIMARY KEY (habit_id, game_day)
);
ALTER TABLE public.habit_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_completions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.habit_schedules, public.habit_completions FROM PUBLIC, anon, authenticated;

-- Preserve known records without assuming today's schedule applied in the past.
UPDATE public.habits SET best_streak=streak WHERE streak>best_streak;
INSERT INTO public.habit_completions(habit_id,game_day,cleared_at)
  SELECT id,completed_at::date,completed_at FROM public.habits WHERE completed_at IS NOT NULL
  ON CONFLICT DO NOTHING;
INSERT INTO public.habit_schedules(habit_id,since,weekdays)
  SELECT id,CURRENT_DATE,weekdays FROM public.habits h
  WHERE NOT archived AND NOT EXISTS (SELECT 1 FROM public.habit_schedules WHERE habit_id=h.id)
  ON CONFLICT DO NOTHING;
COMMIT;
