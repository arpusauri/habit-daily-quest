import { useEffect, useState } from "react";
import QuestDialog from "./QuestDialog";

const primary = "rounded bg-sky-200 px-3 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-50 disabled:cursor-default";
const secondary = "rounded bg-white/10 px-3 py-2 text-xs font-bold text-white cursor-pointer hover:bg-white/20 disabled:opacity-50";

function TwinPeaks() {
  return (
    <svg aria-hidden="true" viewBox="0 0 74 44" className="w-12 shrink-0" shapeRendering="crispEdges">
      <path fill="#342861" d="M6 42V30h9V17h13v7h6v8h6v-8h6v-7h13v13h9v12z" />
      {[false,true].map(right => (
        <g key={String(right)} transform={right ? "translate(74 0) scale(-1 1)" : undefined}>
          <path fill={right ? "#38bdf8" : "#a78bfa"} d="M2 1h5v5h5v5h11V7h4V4h4v10h-3v5h6v11h-9v6H14v-5H9V20H5V11H2z"/>
          <path fill={right ? "#075985" : "#5b21b6"} d="M5 14h5v5h4v7h6v5h8v5H14v-5H9V20H5z"/>
          <path fill="#121429" d="M14 15h6v3h6v5h-9v-4h-3zM27 25h4v3h-4z"/>
          <path fill="#fde68a" d="M19 19h5v3h-5z"/>
          <path fill="white" d="M22 30h4v4h-4z"/>
        </g>
      ))}
    </svg>
  );
}

export default function PartyPanel({ apiUrl, authFetch, currentUserId, onSocialGems, revision, refreshTrigger }) {
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const refresh = () => setReload(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authFetch(apiUrl + "/api/party", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setState(data);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    load();
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, open ? 15000 : 60000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [apiUrl, authFetch, currentUserId, revision, refreshTrigger, open, reload]);

  const { party, invites = [], candidates = [], reward } = state ?? {};
  const leader = party?.leader === currentUserId;
  const count = party?.members.filter(m => m.joined).length;
  const mine = party?.members.find(m => m.id === currentUserId)?.points;
  const won = party?.hp && party.damage >= party.hp && party.contributors >= 2;
  const left = party?.hp ? Math.max(0, party.hp - party.damage) : 0;
  const summary = failed ? "Retry" : !state ? "Loading…" :
    !party ? (invites.length ? invites.length + (invites.length === 1 ? " invitation" : " invitations") : "Create party") :
    !party.hp ? count + "/4 in lobby" : party.claimed ? "Claimed" :
    won ? (mine ? "Claim reward" : "Contribute to claim") : left ? left + " / " + party.hp + " HP" : "Need 2 contributors";
  const progress = party?.hp && (
    <span className="block mt-2 h-1.5 rounded-full overflow-hidden bg-white/20">
      <span className="block h-full bg-sky-300 motion-safe:transition-all" style={{ width: left / party.hp * 100 + "%" }} />
    </span>
  );

  async function act(action, target, id = party?.id) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setConfirm(false);
    try {
      const response = await authFetch(apiUrl + "/api/party/" + action, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, target }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (action === "claim") {
        onSocialGems(currentUserId, result.gems);
        setMessage("Victory! +" + reward + " gems");
      }
    } catch (error) {
      setMessage(error.message || "Could not update the party.");
    } finally {
      refresh();
      setBusy(false);
    }
  }

  const content = (
    <section className="rounded-lg p-4 sm:p-5 bg-gradient-to-br from-indigo-950 via-slate-900 to-sky-950 text-white">
      <header className="flex items-center gap-2 pr-8 border-b border-white/15 pb-3">
        <TwinPeaks />
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-sky-200 font-bold">Weekly party</p>
          <h2 className="text-base font-black">Twin Drakes</h2>
        </div>
        <button className="ml-auto size-8 shrink-0 grid place-items-center cursor-pointer rounded-full text-sky-200 hover:bg-white/10"
          aria-label="Refresh party" title="Refresh party" disabled={busy} onClick={refresh}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7" />
          </svg>
        </button>
      </header>
      <p role="status" className="text-sm font-bold text-sky-200 mt-3 empty:hidden">{message}</p>
      {failed ? <p role="alert">Could not load the party. Try refreshing.</p> :
        !state ? <p>Loading…</p> : !party ? (
          <div className="mt-4 space-y-3 text-sm">
            <p>Team up with 1–3 friends. Each quest deals 10 damage after the fight starts.</p>
            {invites.map(invite => (
              <div key={invite.id} className="flex flex-wrap items-center gap-2 bg-white/10 rounded p-2">
                <strong className="flex-1 min-w-24 wrap-anywhere">{invite.username} invited you</strong>
                <button className={primary} disabled={busy} onClick={() => act("accept", null, invite.id)}>Join</button>
                <button className={secondary} disabled={busy} onClick={() => act("decline", null, invite.id)}>Decline</button>
              </div>
            ))}
            <button className={primary} disabled={busy} onClick={() => act("create")}>Create party</button>
            <p className="text-xs text-slate-300">Joining or creating clears other invites. Only names and damage are shared. Resets Monday.</p>
          </div>
        ) : (
          <div className="mt-4 text-sm">
            <div className="flex justify-between gap-2 font-bold">
              <span>{party.hp ? won ? "Victory!" : "Boss health" : "Party lobby"}</span>
              <span>{party.hp ? left + " / " + party.hp + " HP" : count + "/4 joined"}</span>
            </div>
            {progress}
            <ul className="my-3 divide-y divide-white/15">
              {party.members.map(m => (
                <li key={m.id} className="py-2 flex gap-2 items-center">
                  <span title={m.username} className="min-w-0 truncate flex-1 font-bold">{m.username}{m.id === currentUserId && " (you)"}</span>
                  <span className="text-xs text-sky-200">{party.hp ? m.points + " DMG" : m.id === party.leader ? "Leader" : m.joined ? "Ready" : "Invited"}</span>
                  {leader && !party.hp && m.id !== currentUserId && (
                    <button className={secondary} disabled={busy} onClick={() => act("remove", m.id)}>{m.joined ? "Remove" : "Cancel"}</button>
                  )}
                </li>
              ))}
            </ul>
            {party.hp ? <>
              <p className="text-xs text-slate-200 mb-3">10 damage per quest. Two players must contribute to win. Deal damage to claim before Monday.</p>
              <button disabled={busy || party.claimed || !won || !mine} className={primary} onClick={() => act("claim")}>
                {party.claimed ? "Weekly reward claimed" : won && mine ? "Claim " + reward + " gems" : reward + " gems · Once per week"}
              </button>
            </> : leader ? <>
              {party.members.length < 4 && (candidates.length ?
                <label className="block min-w-0 text-xs text-sky-100">Invite a friend
                  <select className="w-full block min-w-0 max-w-full rounded p-2 mt-1 bg-slate-800 text-white border border-white/30"
                    value="" disabled={busy} onChange={e => act("invite", Number(e.target.value))}>
                    <option value="" disabled>Choose a friend…</option>
                    {candidates.map(c => <option key={c.id} value={c.id}>{c.username}</option>)}
                  </select>
                </label> : <p className="text-xs text-sky-100">No available friends. Add friends in Leaderboard → Manage friends.</p>)}
              <p className="my-3 text-xs text-slate-200">Start with 2–4 players. Starting locks boss HP and closes pending invites.</p>
              <button className={primary} disabled={busy || count < 2} onClick={() => act("start")}>Start fight</button>
            </> : <p>Waiting for the leader to start the fight.</p>}
            <div className="mt-4 border-t border-white/10 pt-3">
              {confirm ? <>
                <p className="text-xs mb-2">{party.hp ? "Your damage stays. You cannot rejoin or claim here after leaving." : leader ? "Close the lobby for everyone?" : "Leave this lobby?"}</p>
                <button className={secondary} onClick={() => setConfirm(false)}>Stay</button>
                <button className={secondary} disabled={busy} onClick={() => act("leave")}>Confirm</button>
              </> : <button className="text-xs text-slate-300 underline cursor-pointer" onClick={() => setConfirm(true)}>
                {leader && !party.hp ? "Disband party" : "Leave party"}
              </button>}
            </div>
          </div>
        )}
    </section>
  );

  return (
    <>
      <button type="button" aria-haspopup="dialog"
        className="col-span-full w-full min-w-0 rounded-sm border border-indigo-400/20 bg-linear-to-br from-indigo-950 via-slate-900 to-sky-950 p-3 text-left text-white cursor-pointer hover:brightness-110"
        onClick={() => { setConfirm(false); setMessage(""); setOpen(true); }}>
        <span className="flex items-center gap-3">
          <TwinPeaks />
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider font-black text-sky-200">
              Weekly party <span aria-hidden="true">↗</span>
            </span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-sm font-black">Twin Drakes</span>
              <span className="text-xs font-semibold text-sky-100 tabular-nums">{summary}</span>
            </span>
          </span>
        </span>
        {party?.hp && <>
          {progress}
          <span className="mt-1.5 flex justify-between text-[11px] font-medium text-sky-100">
            <span>{count}/4 members</span><span>You · {mine} DMG</span>
          </span>
        </>}
      </button>
      {open && <QuestDialog title="Weekly party" onClose={() => setOpen(false)}>{content}</QuestDialog>}
    </>
  );
}
