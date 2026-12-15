# Quest board v1.1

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
