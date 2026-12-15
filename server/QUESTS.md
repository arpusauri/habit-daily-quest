# Quest board v1.2

## Weekly boss rollout

After the v1.1 quest and achievement migrations, apply [20261215_boss.sql](migrations/20261215_boss.sql) before deploying the server and client together. The migration adds weekly results, ticket balances, four achievement definitions and a stats function. The first hit after deployment starts the fight. Previous completions do not deal retroactive damage.

Bosses rotate every Monday in the game time zone, starting with Verdant Slime King on December 14, 2026. The first hit locks HP at 70% of the remaining scheduled base damage, rounded up. Count today through Sunday at 10 per scheduled quest and 25 per scheduled day. Each completion also adds 20 for a multiple of seven in that habit’s streak and 30 per newly earned weekly mission. A Perfect Day adds 25 once. Equipment adds up to 30%, and a 10% critical chance doubles the whole hit. Lifetime damage excludes overkill.

Claim a victory before Monday for 150 gems, 50 shards and one standard gacha ticket. Tickets carry over. The free pull button in the shop spends one ticket. Shard purchases remain separate.

Existing push subscribers can enable Weekly boss in Settings. The reminder job checks for a new boss Monday at 09:00, victory on the next run while unclaimed, expiry Sunday at 00:00 and unclaimed rewards Sunday at 18:00. Use the v1.1 scheduler below.

## Quest board v1.1

Apply [20261215_quests.sql](migrations/20261215_quests.sql) in the game database after the existing migrations and before rolling out the API. Run `npm ci` in `server`. Deploy the API and client together. Existing quests default to every day. The game uses the PostgreSQL session time zone for weekday selection, reset, mission periods and reminders.

A quest completion that clears the last scheduled quest grants 10 extra gems once per day. Editing a schedule or deleting a quest alone does not pay a bonus. On Monday the weekly counters restart. Clearing 10 quests pays 30 gems, playing on 4 distinct days pays 25, and earning 3 Perfect Days pays 40. Awards are automatic on completion. The first week includes existing activity from that week for quest and active day goals.

## Enable Web Push

1. From `server`, run `npx web-push generate-vapid-keys` once. Keep the same pair across deployments. Store the private key only on the server.
2. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (a contact such as `mailto:admin@example.com`) in the API environment. Without these, the rest of the game works and the client explains that push is unavailable.
3. For an always-running Node server set `PUSH_SCHEDULER=true`. The API checks on startup and every 15 minutes. For serverless hosting instead set a random `CRON_SECRET` and schedule an authenticated GET to `/api/cron/reminders` every 15 minutes with an `Authorization: Bearer <CRON_SECRET>` header. The route is disabled without the secret.
4. Serve the client over HTTPS or localhost. In Settings → Notifications, enable push and allow the browser prompt. Subscriptions belong to the current browser profile. Enabling another account on the same browser transfers the subscription. Turn push off on shared devices before signing out.
5. Check with a subscribed device and an unfinished quest at 09:00 game time. Streak reminders run at 20:00 for unfinished quests with a streak. Weekly reminders run Monday at noon. Each category is sent at most once per game day per device. Failed deliveries can retry within that hour. Expired subscriptions are removed.

## Local verification

Use the test setup at the top of [tests/achievements.cjs](tests/achievements.cjs) and run `node server/tests/achievements.cjs` from the repository root. Tests use an isolated database, mock auth and simulated push delivery. No real VAPID credentials are needed.
