-- Apply after the updated frontend and API are serving leaderboard and showcase requests.
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
  public.users, public.habits, public.daily_activity,
  public.inventory, public.gacha_history, public.limited_banners
FROM PUBLIC, anon, authenticated;

-- Table-level revokes leave directly granted column privileges in place.
DO $$
DECLARE
  game_table record;
  api_role name;
BEGIN
  FOR game_table IN
    SELECT c.oid, c.relname, string_agg(format('%I', a.attname), ', ') AS columns
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public'
      AND c.relname IN ('users', 'habits', 'daily_activity', 'inventory', 'gacha_history', 'limited_banners')
    GROUP BY c.oid, c.relname
  LOOP
    EXECUTE format(
      'REVOKE ALL PRIVILEGES (%s) ON TABLE public.%I FROM PUBLIC, anon, authenticated',
      game_table.columns, game_table.relname
    );
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', game_table.relname);

    FOREACH api_role IN ARRAY ARRAY['anon'::name, 'authenticated'::name]
    LOOP
      IF has_any_column_privilege(api_role, game_table.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
         OR has_table_privilege(api_role, game_table.oid, 'DELETE, TRUNCATE, TRIGGER') THEN
        RAISE EXCEPTION 'Role % still has privileges on public.%', api_role, game_table.relname;
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS read_users ON public.users;
DROP POLICY IF EXISTS read_habits ON public.habits;
DROP POLICY IF EXISTS read_daily_activity ON public.daily_activity;
DROP POLICY IF EXISTS read_inventory ON public.inventory;
DROP POLICY IF EXISTS read_gacha_history ON public.gacha_history;

COMMIT;
