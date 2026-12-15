-- Apply after the friends and social migrations.
BEGIN;
CREATE TABLE IF NOT EXISTS public.quest_parties (
  id serial PRIMARY KEY,
  leader_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  monday date NOT NULL,
  started_at timestamptz,
  hp integer CHECK (hp > 0),
  UNIQUE (id, monday)
);

CREATE TABLE IF NOT EXISTS public.quest_party_members (
  party_id integer NOT NULL,
  monday date NOT NULL,
  player_id integer REFERENCES public.users(id) ON DELETE CASCADE,
  joined boolean NOT NULL DEFAULT false,
  PRIMARY KEY (party_id, player_id),
  FOREIGN KEY (party_id, monday) REFERENCES public.quest_parties(id, monday) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS quest_party_one_per_week
  ON public.quest_party_members (player_id, monday) WHERE joined;
CREATE INDEX IF NOT EXISTS quest_party_invites
  ON public.quest_party_members (player_id, monday) WHERE NOT joined;

ALTER TABLE public.social_completions ADD COLUMN IF NOT EXISTS party_id integer
  REFERENCES public.quest_parties(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS party_hits ON public.social_completions(party_id,player_id)
  WHERE party_id IS NOT NULL;

ALTER TABLE public.quest_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_party_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quest_parties, public.quest_party_members FROM PUBLIC, anon, authenticated;
COMMIT;
