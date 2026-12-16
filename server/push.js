const webPush = require("web-push");
const { missedQuests } = require("./quests");

const messages = {
  daily: ["Daily quests", "You still have quests to clear today."],
  streak: ["Keep your streak", "Finish your remaining streak quests before reset."],
  weekly: ["New weekly missions", "Your weekly goals have reset. See the new rewards."],
};

const bossMessages = {
  arrival: ["New weekly boss", "Complete quests to damage this week’s boss."],
  victory: ["Boss defeated", "Claim your gems, shards and ticket on the quest board."],
  unclaimed: ["Unclaimed boss rewards", "Collect your rewards before Monday’s reset."],
  expiry: ["24 hours left", "Finish this week’s boss before Monday’s reset."],
};

function validSubscription(subscription) {
  try {
    const { endpoint, keys } = subscription;
    const url = new URL(endpoint);
    const allowed = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"];
    return endpoint.length <= 1800 && url.protocol === "https:" && !url.port &&
      !url.username && !url.password && !url.hash &&
      (allowed.includes(url.hostname) || url.hostname.endsWith(".notify.windows.com")) &&
      typeof keys.p256dh === "string" && /^[\w-]{87}$/.test(keys.p256dh) &&
      typeof keys.auth === "string" && /^[\w-]{22}$/.test(keys.auth);
  } catch {
    return false;
  }
}

function validPreferences(prefs) {
  return Object.keys(messages).every(key => typeof prefs?.[key] === "boolean") &&
    (prefs.boss === undefined || typeof prefs.boss === "boolean");
}

// Use the same calendar as the quest reset. Claim each delivery before sending
// so multiple API replicas or overlapping scheduler runs do not send duplicates.
async function deliver(pool, send = webPush.sendNotification.bind(webPush)) {
  const { rows } = await pool.query(`
    WITH clock AS (
      SELECT CURRENT_DATE::text AS day, EXTRACT(ISODOW FROM CURRENT_DATE)::int AS weekday,
        CASE EXTRACT(HOUR FROM CURRENT_TIMESTAMP)
          WHEN 9 THEN 'daily' WHEN 20 THEN 'streak'
          WHEN 12 THEN CASE WHEN EXTRACT(ISODOW FROM CURRENT_DATE) = 1 THEN 'weekly' END
        END AS kind
    )
    UPDATE quest_push p SET last_sent = last_sent || jsonb_build_object(kind, day)
    FROM clock
    WHERE kind IS NOT NULL AND preferences -> kind = 'true'::jsonb
      AND last_sent ->> kind IS DISTINCT FROM day
      AND (kind = 'weekly' OR EXISTS (
        SELECT 1 FROM habits h WHERE h.user_id = p.user_id AND NOT h.archived AND weekday = ANY(h.weekdays)
        AND h.completed_at::date IS DISTINCT FROM CURRENT_DATE
        AND (h.weekly_start IS NULL OR EXISTS (
          SELECT 1 FROM weekly_goal(h.id,CURRENT_DATE) WHERE cardinality(days)<target
        ))
        AND (kind = 'daily' OR (h.streak > 0 AND EXISTS (
          ${missedQuests(false)}
          SELECT 1 FROM quests q JOIN users u ON u.id = q.user_id
          WHERE q.id = h.id AND q.missed_days <= COALESCE(u.streak_shield, 0)
        )))
      ))
    RETURNING p.endpoint, p.keys, p.user_id, kind, day`);
  const bosses = await pool.query(`
    WITH clock AS (
      SELECT date_trunc('week',CURRENT_DATE)::date AS monday_date,
        EXTRACT(ISODOW FROM CURRENT_DATE) AS weekday, EXTRACT(HOUR FROM CURRENT_TIMESTAMP) AS hr
    ), pending AS (
      SELECT p.endpoint, p.user_id, monday_date::text AS stamp, CASE
        WHEN hp=damage AND p.last_sent->>'victory' IS DISTINCT FROM monday_date::text THEN 'victory'
        WHEN hp=damage AND weekday=7 AND hr=18 THEN 'unclaimed'
        WHEN hp=damage THEN NULL
        WHEN weekday=1 AND hr=9 THEN 'arrival'
        WHEN weekday=7 AND hr=0 THEN 'expiry'
      END AS kind
      FROM quest_push p CROSS JOIN clock
      LEFT JOIN weekly_boss b ON b.user_id=p.user_id AND b.monday=monday_date
      WHERE p.preferences->'boss'='true'::jsonb AND b.claimed IS NOT TRUE
    )
    UPDATE quest_push p SET last_sent=p.last_sent || jsonb_build_object(kind,stamp)
    FROM pending q WHERE p.endpoint=q.endpoint AND p.user_id=q.user_id AND kind IS NOT NULL
      AND p.preferences->'boss'='true'::jsonb AND p.last_sent->>kind IS DISTINCT FROM stamp
    RETURNING p.endpoint,p.keys,p.user_id,kind,stamp AS day`);
  rows.push(...bosses.rows);
  for (let i = 0; i < rows.length; i += 10) {
    await Promise.all(rows.slice(i, i + 10).map(async ({ endpoint, keys, user_id, kind, day }) => {
      const [title, body] = messages[kind] ?? bossMessages[kind];
      try {
        await send({ endpoint, keys }, JSON.stringify({ title, body, kind }), { TTL: 3600, timeout: 8000 });
      } catch (error) {
        if ([404, 410].includes(error.statusCode)) {
          await pool.query("DELETE FROM quest_push WHERE endpoint=$1 AND user_id=$2", [endpoint, user_id]);
        } else {
          console.error("Push delivery failed", error.statusCode);
          await pool.query(`UPDATE quest_push SET last_sent = last_sent - $3::text
            WHERE endpoint=$1 AND user_id=$2 AND last_sent ->> $3::text = $4`, [endpoint, user_id, kind, day]);
        }
      }
    }));
  }
}

function setupPush(app, pool, auth) {
  const { VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET } = process.env;
  let publicKey = null;
  if (VAPID_SUBJECT && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
    webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    publicKey = VAPID_PUBLIC_KEY;
  }

  app.post("/api/push/status", auth, async (req, res) => {
    const { rows } = await pool.query(
      "SELECT preferences FROM quest_push WHERE user_id=$1 AND endpoint=$2",
      [req.userId, req.body?.endpoint || null],
    );
    res.json({ publicKey, preferences: rows[0]?.preferences });
  });

  app.put("/api/push", auth, async (req, res) => {
    const { subscription, preferences } = req.body ?? {};
    if (!publicKey) return res.status(503).json({ error: "Push is unavailable." });
    if (!validSubscription(subscription) || !validPreferences(preferences)) {
      return res.status(400).json({ error: "Unsupported subscription or preferences." });
    }
    await pool.query(`INSERT INTO quest_push (endpoint, user_id, keys, preferences)
      VALUES ($1,$2,$3,$4) ON CONFLICT (endpoint) DO UPDATE SET
      user_id=EXCLUDED.user_id, keys=EXCLUDED.keys, preferences=EXCLUDED.preferences`,
      [subscription.endpoint, req.userId, subscription.keys, preferences]);
    res.sendStatus(204);
  });

  app.delete("/api/push", auth, async (req, res) => {
    await pool.query("DELETE FROM quest_push WHERE user_id=$1 AND endpoint=$2",
      [req.userId, req.body?.endpoint]);
    res.sendStatus(204);
  });

  app.get("/api/cron/reminders", async (req, res) => {
    if (!CRON_SECRET || req.get("Authorization") !== "Bearer " + CRON_SECRET) return res.sendStatus(403);
    if (!publicKey) return res.sendStatus(503);
    await deliver(pool);
    res.sendStatus(204);
  });
  if (publicKey && !process.env.VERCEL && process.env.PUSH_SCHEDULER === "true") {
    const tick = () => deliver(pool).catch(error => console.error("Reminder job failed", error.message));
    tick();
    setInterval(tick, 15 * 60 * 1000).unref();
  }
}

module.exports = { setupPush, deliver, validSubscription, validPreferences };
