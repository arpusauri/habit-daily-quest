BEGIN;

CREATE TABLE IF NOT EXISTS public.friendships (
  sender_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  CHECK (sender_id <> recipient_id),
  PRIMARY KEY (sender_id, recipient_id)
);

-- Opposite requests must never create a second relationship.
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair ON public.friendships
  (least(sender_id, recipient_id), greatest(sender_id, recipient_id));
CREATE INDEX IF NOT EXISTS friendships_recipient ON public.friendships (recipient_id);
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.friendships FROM PUBLIC, anon, authenticated;
COMMIT;
