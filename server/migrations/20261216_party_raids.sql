BEGIN;
-- Existing parties use the leader's name until the leader chooses a custom name.
ALTER TABLE public.quest_parties ADD COLUMN IF NOT EXISTS name varchar(32)
  CHECK (name IS NULL OR length(btrim(name)) > 0);
COMMIT;
