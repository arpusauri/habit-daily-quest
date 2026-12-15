const friends = `SELECT CASE WHEN sender_id=$1 THEN recipient_id ELSE sender_id END AS peer,
    accepted_at FROM friendships
    WHERE (sender_id=$1 OR recipient_id=$1) AND accepted_at IS NOT NULL`;

async function cheer(pool, sender, target) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // Lock the friendship until delivery, then lock balances in a stable order.
    // Concurrent cheers must see the latest daily counts for both players.
    const { rows } = await db.query(`SELECT peer FROM (${friends} FOR SHARE) f
      WHERE ($2::int IS NULL OR peer=$2) ORDER BY peer`, [sender, target]);
    const ids = rows.map(row => row.peer);
    await db.query("SELECT id FROM users WHERE id=ANY($1::int[]) ORDER BY id FOR UPDATE", [[sender, ...ids]]);
    const result = await db.query(`WITH eligible AS (
        SELECT id, row_number() OVER (ORDER BY id) +
          (SELECT count(*) FROM friend_cheers WHERE game_day=CURRENT_DATE AND sender_id=$1) AS position,
          (SELECT count(*) FROM friend_cheers WHERE game_day=CURRENT_DATE AND recipient_id=id) AS received
        FROM unnest($2::int[]) AS targets(id)
        WHERE NOT EXISTS (SELECT 1 FROM friend_cheers WHERE game_day=CURRENT_DATE
          AND sender_id=$1 AND recipient_id=id)
      ), sent AS (
        INSERT INTO friend_cheers(sender_id, recipient_id, game_day, sent_at, sender_gems, recipient_gems)
        SELECT $1,id,CURRENT_DATE,CURRENT_TIMESTAMP,
          CASE WHEN position<=5 THEN 2 ELSE 0 END, CASE WHEN received<5 THEN 5 ELSE 0 END
        FROM eligible ON CONFLICT DO NOTHING RETURNING *
      ), credits AS (
        SELECT $1::int AS id, sum(sender_gems)::int AS amount FROM sent
        UNION ALL SELECT recipient_id,recipient_gems FROM sent
      ), paid AS (
        UPDATE users u SET gems=COALESCE(gems,0)+amount FROM credits
        WHERE u.id=credits.id AND amount>0 RETURNING u.id
      )
      SELECT count(*)::int AS count, COALESCE(sum(sender_gems),0)::int AS earned FROM sent`,
      [sender, ids]);
    await db.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

function setupSocial(app, pool, auth, isGameId) {
  app.get("/api/social", auth, async (req, res) => {
    const args = [req.userId];
    const { rows: [state] } = await pool.query(`WITH friends AS (${friends})
      SELECT CURRENT_DATE::text AS today, u.gems,
        (SELECT count(*)::int FROM friend_cheers WHERE sender_id=$1 AND game_day=CURRENT_DATE) AS sent,
        COALESCE((SELECT json_agg(info ORDER BY username, id) FROM (
          SELECT peer AS id, p.username,
            EXISTS(SELECT 1 FROM friend_cheers WHERE sender_id=$1 AND recipient_id=peer AND game_day=CURRENT_DATE) AS cheered,
            EXISTS(SELECT 1 FROM friend_cheers WHERE recipient_id=$1 AND sender_id=peer AND game_day=CURRENT_DATE) AS received
          FROM friends JOIN users p ON p.id=peer
        ) info),'[]') AS partners
      FROM users u WHERE u.id=$1`, args);
    const { rows: feed } = await pool.query(`WITH friends AS (${friends})
      SELECT peer AS id, u.username, game_day::text AS day, perfect,
        new_level AS level, boss_name AS boss
      FROM friends JOIN social_completions c ON c.player_id=peer AND happened_at>=accepted_at
      JOIN users u ON u.id=peer
      WHERE game_day BETWEEN CURRENT_DATE-6 AND CURRENT_DATE AND (perfect OR new_level IS NOT NULL OR boss_name IS NOT NULL)
      ORDER BY happened_at DESC, peer LIMIT 30`, args);
    res.set("Cache-Control","private, no-store").json({ ...state, feed });
  });

  app.post("/api/social/cheer/:target", auth, async (req, res) => {
    const { target } = req.params;
    if (target !== "all" && !isGameId(target)) return res.status(400).json({ error: "Invalid player." });
    const result = await cheer(pool, req.userId, target === "all" ? null : Number(target));
    if (!result.count) return res.status(409).json({ error: "No eligible friends left to cheer today." });
    res.json(result);
  });

  app.post("/api/social/inbox", auth, async (req, res) => {
    const { rows } = await pool.query(`WITH friends AS (${friends})
      UPDATE friend_cheers c SET seen=true FROM friends JOIN users u ON u.id=peer
      WHERE c.recipient_id=$1 AND c.sender_id=peer AND NOT seen
        AND sent_at>=accepted_at AND game_day>=CURRENT_DATE-6
      RETURNING u.username, c.recipient_gems AS gems`, [req.userId]);
    const { rows: [player] } = await pool.query("SELECT gems FROM users WHERE id=$1", [req.userId]);
    res.json({ cheers: rows, gems: player.gems });
  });
}

module.exports = { setupSocial };
