const reward = 50;
const monday = "date_trunc('week',CURRENT_DATE)::date";
const friends = `SELECT CASE WHEN sender_id=$1 THEN recipient_id ELSE sender_id END AS id
  FROM friendships WHERE accepted_at IS NOT NULL AND (sender_id=$1 OR recipient_id=$1)`;

// The quest transaction stamps each completion with at most one party ID.
// Damage already earned stays with the party even if someone leaves.
const battles = `WITH contributions AS (
  SELECT player_id, count(*)::int * 10 AS points FROM social_completions
  WHERE party_id=$2 GROUP BY player_id
), totals AS (
  SELECT coalesce(sum(points),0)::int AS damage, count(*)::int AS contributors
  FROM contributions
)`;

async function partyState(pool, player) {
  const { rows } = await pool.query(`
    SELECT p.id, p.leader_id AS leader, p.monday::text AS week, p.hp, m.joined,
           u.username, EXISTS(SELECT 1 FROM coop_rewards WHERE player_id=$1 AND monday=p.monday) AS claimed
    FROM quest_party_members m JOIN quest_parties p ON p.id=m.party_id
    JOIN users u ON u.id=p.leader_id
    WHERE m.player_id=$1 AND m.monday=${monday}
      AND (m.joined OR p.leader_id IN (${friends})) ORDER BY p.id DESC`, [player]);
  const party = rows.find(row => row.joined);
  if (!party) return { invites: rows, reward };
  const { rows: [stats] } = await pool.query(`${battles}
    SELECT damage, contributors, COALESCE((
      SELECT json_agg(roster ORDER BY joined DESC, username) FROM (
        SELECT u.id, u.username, m.joined, coalesce(c.points,0) AS points
        FROM quest_party_members m JOIN users u ON u.id=m.player_id
        LEFT JOIN contributions c ON c.player_id=m.player_id
        WHERE m.party_id=$2 AND (m.joined OR $1=$3)
      ) roster
    ),'[]') AS members FROM totals`, [player, party.id, party.leader]);
  const candidates = !party.hp && party.leader === player ? (await pool.query(`
    SELECT id, username FROM users WHERE id IN (${friends})
    AND NOT EXISTS (SELECT 1 FROM quest_party_members WHERE player_id=users.id
      AND monday=${monday} AND (joined OR party_id=$2)) ORDER BY username`, [player,party.id])).rows : [];
  return { party: { ...party, ...stats }, candidates, reward };
}

class PartyConflict extends Error {}

async function updateParty(db, player, action, id, target) {
  if (action === "create") {
    const { rows } = await db.query(`INSERT INTO quest_parties(leader_id,monday)
      VALUES ($1,${monday}) RETURNING id`, [player]);
    await db.query(`INSERT INTO quest_party_members(party_id,monday,player_id,joined)
      VALUES ($1,${monday},$2,true)`, [rows[0].id,player]);
    return;
  }
  // Serialize invitations, capacity checks, starting, leaving and claiming.
  const { rows: [party] } = await db.query(`SELECT * FROM quest_parties
    WHERE id=$1 AND monday=${monday} FOR UPDATE`, [id]);
  if (!party) throw new PartyConflict("That party is no longer available.");
  const { rows: members } = await db.query("SELECT * FROM quest_party_members WHERE party_id=$1", [id]);
  const self = members.find(m => m.player_id === player);
  if (!self) throw new PartyConflict("You are not in this party.");
  const leader = party.leader_id === player;
  const joined = members.filter(m => m.joined);
  if (action === "leave" && self.joined) {
    if (leader && !party.hp) {
      await db.query("DELETE FROM quest_parties WHERE id=$1", [id]);
    } else {
      await db.query("DELETE FROM quest_party_members WHERE party_id=$1 AND player_id=$2", [id,player]);
    }
    return;
  }
  if (action === "claim" && self.joined && party.hp) {
    const { rows } = await db.query(`${battles}, paid AS (
      INSERT INTO coop_rewards(player_id,monday)
      SELECT $1,${monday} FROM totals WHERE damage >= $3 AND contributors >= 2
        AND EXISTS(SELECT 1 FROM contributions WHERE player_id=$1)
      ON CONFLICT DO NOTHING RETURNING player_id
    ) UPDATE users SET gems=coalesce(gems,0)+$4 FROM paid
      WHERE id=player_id RETURNING gems`, [player,id,party.hp,reward]);
    if (!rows.length) throw new PartyConflict("No weekly party reward available.");
    return rows[0];
  }
  if (party.hp) throw new PartyConflict("The fight has already started.");
  if (!self.joined && action === "decline") {
    await db.query("DELETE FROM quest_party_members WHERE party_id=$1 AND player_id=$2", [id,player]);
    return;
  }
  if (!self.joined && action === "accept") {
    const check = await db.query(friends, [player]);
    if (!check.rows.some(f => f.id === party.leader_id)) throw new PartyConflict("Invitation expired.");
    await db.query("UPDATE quest_party_members SET joined=true WHERE party_id=$1 AND player_id=$2", [id,player]);
    return;
  }
  if (!leader || !self.joined) throw new PartyConflict("Only the leader can manage the lobby.");
  if (action === "invite") {
    if (members.length >= 4) throw new PartyConflict("All four places are reserved.");
    const result = await db.query(`INSERT INTO quest_party_members(party_id,monday,player_id)
      SELECT $2,${monday},id FROM (${friends}) f WHERE id=$3
        AND NOT EXISTS (SELECT 1 FROM quest_party_members WHERE player_id=$3 AND joined AND monday=${monday})
      ON CONFLICT DO NOTHING RETURNING player_id`, [player,id,target]);
    if (!result.rows.length) throw new PartyConflict("Choose an available friend.");
    return;
  }
  if (action === "remove" && target !== player) {
    await db.query("DELETE FROM quest_party_members WHERE party_id=$1 AND player_id=$2", [id,target]);
    return;
  }
  if (action === "start") {
    if (joined.length < 2) throw new PartyConflict("Wait for a friend to join.");
    await db.query("DELETE FROM quest_party_members WHERE party_id=$1 AND NOT joined", [id]);
    await db.query(`UPDATE quest_parties SET started_at=CURRENT_TIMESTAMP,
      hp=10*$2::int*(monday+7-CURRENT_DATE) WHERE id=$1`, [id,joined.length]);
    return;
  }
  throw new PartyConflict("Invalid party action.");
}

function setupParties(app, pool, auth, isGameId) {
  app.get("/api/party", auth, async (req,res) => {
    res.set("Cache-Control","private, no-store").json(await partyState(pool,req.userId));
  });
  app.post("/api/party/:action", auth, async (req,res) => {
    const { action } = req.params;
    const { id, target } = req.body ?? {};
    if ((action !== "create" && !isGameId(id)) ||
        (["invite","remove"].includes(action) && !isGameId(target))) {
      return res.status(400).json({error:"Invalid party or player."});
    }
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const result = await updateParty(db,req.userId,action,Number(id),Number(target));
      if (action === "create" || action === "accept") {
        await db.query(`DELETE FROM quest_party_members WHERE player_id=$1 AND NOT joined AND monday=${monday}`, [req.userId]);
      }
      await db.query("COMMIT");
      res.json(result ?? {ok:true});
    } catch (error) {
      await db.query("ROLLBACK");
      if (error.code === "23505") return res.status(409).json({error:"You already have a party."});
      if (error instanceof PartyConflict) return res.status(409).json({error:error.message});
      throw error;
    } finally {
      db.release();
    }
  });
}

module.exports = { setupParties };
