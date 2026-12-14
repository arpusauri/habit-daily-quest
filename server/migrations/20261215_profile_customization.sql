-- Apply after 20261215_achievements.sql and before deploying the profile API.
-- Existing equipped badges stay in slot one. No currency or inventory changes.
BEGIN;
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS badge_two text,
  ADD COLUMN IF NOT EXISTS badge_three text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.users'::regclass
                 AND conname = 'profile_badge_two_owned') THEN
    ALTER TABLE public.users
      ADD CONSTRAINT profile_badge_two_owned FOREIGN KEY (id, badge_two)
        REFERENCES public.player_achievements(user_id, achievement_id),
      ADD CONSTRAINT profile_badge_three_owned FOREIGN KEY (id, badge_three)
        REFERENCES public.player_achievements(user_id, achievement_id),
      ADD CONSTRAINT profile_unique_badges CHECK (
        (badge_two IS NULL OR (equipped_badge IS NOT NULL AND badge_two <> equipped_badge))
        AND (badge_three IS NULL OR (badge_two IS NOT NULL AND badge_three <> equipped_badge AND badge_three <> badge_two))
      ),
      ADD CONSTRAINT profile_valid_bio CHECK (
        jsonb_typeof(profile) = 'object' AND char_length(coalesce(profile->>'bio','')) <= 100
      );
  END IF;
END $$;
COMMIT;
