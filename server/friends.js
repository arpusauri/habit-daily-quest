const { rateLimit } = require("express-rate-limit");

const actions = new Map([
  ["request", `INSERT INTO friendships (sender_id, recipient_id)
    SELECT $1, id FROM users WHERE id=$2
    ON CONFLICT DO NOTHING RETURNING recipient_id`],
  ["accept", `UPDATE friendships SET accepted_at=CURRENT_TIMESTAMP
    WHERE sender_id=$2 AND recipient_id=$1 AND accepted_at IS NULL RETURNING sender_id`],
  ["decline", `DELETE FROM friendships
    WHERE sender_id=$2 AND recipient_id=$1 AND accepted_at IS NULL RETURNING sender_id`],
  ["cancel", `DELETE FROM friendships
    WHERE sender_id=$1 AND recipient_id=$2 AND accepted_at IS NULL RETURNING recipient_id`],
  ["remove", `WITH removed AS (
      DELETE FROM friendships WHERE accepted_at IS NOT NULL
      AND ((sender_id=$1 AND recipient_id=$2) OR (sender_id=$2 AND recipient_id=$1))
      RETURNING sender_id
    ), revoked AS (
      DELETE FROM quest_party_members m USING quest_parties p
      WHERE m.party_id=p.id AND NOT m.joined AND EXISTS (SELECT 1 FROM removed)
        AND ((p.leader_id=$1 AND m.player_id=$2) OR (p.leader_id=$2 AND m.player_id=$1))
    ) SELECT sender_id FROM removed`],
]);

function setupFriends(app, pool, auth, isGameId) {
  const limitRequests = rateLimit({
    windowMs: 60000, limit: 15, keyGenerator: req => String(req.userId),
    skip: req => req.params.action !== "request",
    message: { error: "Too many requests. Try again in a minute." },
  });

  app.get("/api/friends", auth, async (req, res) => {
    const { rows } = await pool.query(`
      SELECT u.id, u.username, u.level,
        CASE WHEN f.accepted_at IS NOT NULL THEN 'friends'
             WHEN f.sender_id=$1 THEN 'sent' ELSE 'received' END AS status
      FROM friendships f
      JOIN users u ON u.id=CASE WHEN f.sender_id=$1 THEN f.recipient_id ELSE f.sender_id END
      WHERE f.sender_id=$1 OR f.recipient_id=$1
      ORDER BY f.requested_at DESC, u.id`, [req.userId]);
    res.set("Cache-Control", "private, no-store").json({ connections: rows });
  });

  app.post("/api/friends/:id/:action", auth, limitRequests, async (req, res) => {
    const { id, action } = req.params;
    if (!isGameId(id) || !actions.has(action)) {
      return res.status(400).json({ error: "Invalid UID or friend action." });
    }
    if (Number(id) === req.userId) {
      return res.status(400).json({ error: "Enter another player’s UID." });
    }
    const result = await pool.query(actions.get(action), [req.userId, id]);
    if (!result.rows.length) {
      return res.status(409).json({ error: action === "request"
        ? "Check the UID and your existing friends or requests."
        : "This relationship changed. Refresh your friends list." });
    }
    res.json({ ok: true });
  });
}

module.exports = { setupFriends };
