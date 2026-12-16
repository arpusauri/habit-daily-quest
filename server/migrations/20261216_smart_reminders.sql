BEGIN;

-- NULL means off. Store the wall-clock time in the game's database time zone.
ALTER TABLE public.habits
  ADD COLUMN IF NOT EXISTS reminder_time time
    CHECK (reminder_time < time '24:00' AND extract(second FROM reminder_time) = 0),
  ADD COLUMN IF NOT EXISTS reminder_set_at timestamptz;

CREATE INDEX IF NOT EXISTS habits_reminders_due ON public.habits(reminder_time,user_id)
  WHERE NOT archived AND reminder_time IS NOT NULL;

-- Only the latest delivery per device and quest is needed.
CREATE TABLE IF NOT EXISTS public.quest_reminder_deliveries (
  endpoint text REFERENCES public.quest_push(endpoint) ON DELETE CASCADE,
  habit_id integer REFERENCES public.habits(id) ON DELETE CASCADE,
  game_day date NOT NULL,
  PRIMARY KEY (endpoint,habit_id)
);
ALTER TABLE public.quest_reminder_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quest_reminder_deliveries FROM PUBLIC, anon, authenticated;

COMMIT;
