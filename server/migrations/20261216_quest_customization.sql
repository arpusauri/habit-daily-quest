BEGIN;

ALTER TABLE public.habits
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT ''
    CHECK (char_length(description) <= 500),
  ADD COLUMN IF NOT EXISTS edit_revision integer NOT NULL DEFAULT 0;

COMMIT;
