BEGIN;

CREATE TABLE IF NOT EXISTS public.friend_cheers (
  sender_id integer REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_id integer REFERENCES public.users(id) ON DELETE CASCADE,
  game_day date NOT NULL,
  sent_at timestamptz NOT NULL,
  sender_gems integer NOT NULL CHECK (sender_gems IN (0,2)),
  recipient_gems integer NOT NULL CHECK (recipient_gems IN (0,5)),
  seen boolean NOT NULL DEFAULT false,
  PRIMARY KEY (sender_id, game_day, recipient_id),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS friend_cheers_inbox ON public.friend_cheers(recipient_id, game_day);

-- No habit identifiers or free text are stored in the social log.
CREATE TABLE IF NOT EXISTS public.social_completions (
  player_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  game_day date NOT NULL,
  happened_at timestamptz NOT NULL,
  perfect boolean NOT NULL,
  new_level integer,
  boss_name text
);
CREATE INDEX IF NOT EXISTS social_completions_player ON public.social_completions(player_id, game_day);

CREATE TABLE IF NOT EXISTS public.coop_rewards (
  player_id integer REFERENCES public.users(id) ON DELETE CASCADE,
  monday date NOT NULL,
  PRIMARY KEY (player_id, monday)
);

ALTER TABLE public.friend_cheers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coop_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.friend_cheers, public.social_completions, public.coop_rewards
  FROM PUBLIC, anon, authenticated;
COMMIT;
