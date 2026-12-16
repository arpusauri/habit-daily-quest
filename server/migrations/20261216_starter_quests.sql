BEGIN;

-- Existing players keep their boards, including intentionally empty ones.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS starter_quests_pending boolean NOT NULL DEFAULT false;
ALTER TABLE public.users ALTER COLUMN starter_quests_pending SET DEFAULT true;

COMMIT;
