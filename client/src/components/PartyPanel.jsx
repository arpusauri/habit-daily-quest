import { useEffect, useState } from "react";
import { Portrait } from "./ProfileArt";
import { remaining } from "./battleTime";
import RaidArt from "./RaidArt";
import QuestDialog from "./QuestDialog";

const primary = "rounded bg-action hover:bg-action-hover px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-default";
const secondary = "rounded bg-sunken px-3 py-2 text-xs font-bold text-copy cursor-pointer hover:bg-edge disabled:opacity-50";

function NameForm({ party, busy, onCancel, onSave }) {
  const [name, setName] = useState(party?.name ?? "");
  return (
    <form className="mb-3 space-y-2" onSubmit={event => { event.preventDefault(); onSave(name.trim()); }}>
      <label className="block text-xs font-bold text-brand">
        Party name {party ? "" : "(optional)"}
        <input className="mt-1 w-full rounded border border-edge bg-panel p-2 text-sm text-copy"
          placeholder="Use my username" value={name} disabled={busy} maxLength={32}
          onChange={event => setName(event.target.value)} />
      </label>
      <div className="flex gap-2">
        <button className={primary} disabled={busy || (party && !name.trim())}>
          {party ? "Save name" : "Create party"}
        </button>
        {party && <button type="button" className={secondary} onClick={onCancel} disabled={busy}>Cancel</button>}
      </div>
    </form>
  );
}

function Roster({ party, currentUserId, onViewPlayer, remove, busy }) {
  return (
    <ul className="my-2 divide-y divide-line text-sm">
      {party.members.map(m => {
        const self = m.id === currentUserId;
        return (
          <li key={m.id} className="py-2 flex gap-2 items-center">
            <span aria-hidden="true" className="grid place-items-center rounded-full bg-tint size-8 shrink-0 text-brand font-bold">
              <Portrait avatar={m.avatar} username={m.username} />
            </span>
            <div className="flex-1 min-w-0 wrap-anywhere font-bold">
              {onViewPlayer && !self ?
                <button className="cursor-pointer hover:underline text-left" onClick={() => onViewPlayer(m.id)}>{m.username}</button> :
                m.username}
              <div className="text-[11px] font-medium text-muted">
                Lv. {m.level ?? 1}{self && " · You"}{m.id === party.leader && " · Leader"}
              </div>
            </div>
            <span className="text-xs text-brand font-bold tabular-nums">
              {party.hp ? m.points + " DMG" : m.joined ? "Ready" : "Invited"}
            </span>
            {remove && !self && (
              <button className={secondary} disabled={busy} onClick={() => remove(m.id)}>{m.joined ? "Remove" : "Cancel"}</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function PartyPanel({ social, onViewPlayer, apiUrl, authFetch, currentUserId, onSocialGems, revision, refreshTrigger }) {
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(null);
  const refresh = () => setReload(n => n + 1);

  useEffect(() => {
    if (busy) return;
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
    const resume = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [apiUrl, authFetch, currentUserId, revision, refreshTrigger, open, reload, busy]);

  const { party, raid, invites = [], candidates = [], reward } = state ?? {};
  useEffect(() => {
    const delay = Date.parse(raid?.deadline) - Date.now();
    if (delay > 0) {
      const timer = setTimeout(refresh, delay + 250);
      return () => clearTimeout(timer);
    }
  }, [raid?.deadline]);

  const leader = party?.leader === currentUserId;
  const count = party?.members.filter(m => m.joined).length;
  const mine = party?.members.find(m => m.id === currentUserId)?.points;
  const won = party?.hp && party.damage >= party.hp && party.contributors >= 2;
  const left = party?.hp ? Math.max(0, party.hp - party.damage) : 0;
  const status = !party ? "" : !party.hp ?
    (leader ? count < 2 ? "Invite friends to start" : "Ready to start" : "Waiting for leader") :
    party.claimed ? "Reward claimed" : won ? (mine ? "Victory!" : "Contribute to claim") :
    left ? left + " / " + party.hp + " HP" : "Need 2 contributors";
  const actionLabel = failed ? "Retry" : !state ? "Loading…" :
    !party ? (invites.length ? "View invites (" + invites.length + ")" : "Create party") :
    !party.hp ? (leader ? "Manage party" : "View party") :
    won && mine && !party.claimed ? "Claim reward" : "View raid";
  const progress = party?.hp && (
    <span className="block mt-2 h-1.5 rounded-full overflow-hidden bg-edge/60">
      <span className="block h-full bg-highlight motion-safe:transition-[width] duration-500" style={{ width: left / party.hp * 100 + "%" }} />
    </span>
  );

  async function act(action, target, id = party?.id, name) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setConfirm(false);
    try {
      const response = await authFetch(apiUrl + "/api/party/" + action, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, target, name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setEditing(null);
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
    <section className="rounded-lg p-4 sm:p-5 quest-surface">
      <header className="flex items-center gap-2 pr-8 border-b border-line pb-3">
        <span className="w-14 shrink-0"><RaidArt id={raid?.id} /></span>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-brand font-bold">Party Raid</p>
          <h2 className="text-base font-black">{raid?.name}</h2>
          {raid && <p className="text-xs text-muted">Next Monday · {raid.next.name}</p>}
        </div>
        <button className="ml-auto size-8 shrink-0 grid place-items-center cursor-pointer rounded-full text-brand hover:bg-tint"
          aria-label="Refresh party" title="Refresh party" disabled={busy} onClick={refresh}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7" />
          </svg>
        </button>
      </header>
      <p role="status" className="text-sm font-bold text-brand mt-3 empty:hidden">{message}</p>
      {failed ? <p role="alert">Could not load the party. Try refreshing.</p> :
        !state ? <p>Loading…</p> : !party ? (
          <div className="mt-4 space-y-3 text-sm">
            <p>Team up with 1–3 friends. Each quest deals 10 damage after the fight starts.</p>
            {invites.map(invite => (
              <div key={invite.id} className="flex flex-wrap items-center gap-2 bg-tint rounded p-2">
                <strong className="flex-1 min-w-24 wrap-anywhere">{invite.username} invited you to {invite.name}</strong>
                <button className={primary} disabled={busy} onClick={() => act("accept", null, invite.id)}>Join</button>
                <button className={secondary} disabled={busy} onClick={() => act("decline", null, invite.id)}>Decline</button>
              </div>
            ))}
            <NameForm busy={busy} onSave={name => act("create", null, undefined, name || undefined)} />
            <p className="text-xs text-muted">Joining or creating clears other invites. Members see names, avatars, levels and damage. Parties reset Monday.</p>
          </div>
        ) : (
          <div className="mt-4 text-sm">
            {leader && editing === party.id ?
              <NameForm key={party.id} party={party} busy={busy} onCancel={() => { setEditing(null); setMessage(""); }}
                onSave={name => act("rename", null, party.id, name)} /> :
              <div className="flex items-center gap-2 mb-3">
                <h3 className="flex-1 wrap-anywhere font-black text-base">{party.name}</h3>
                {leader && <button className={secondary} disabled={busy} onClick={() => { setEditing(party.id); setMessage(""); }}>Rename</button>}
              </div>}
            <div className="flex justify-between gap-2 font-bold">
              <span>{party.hp ? won ? "Victory!" : "Boss health" : "Party lobby"}</span>
              <span>{party.hp ? left + " / " + party.hp + " HP" : count + "/4 joined"}</span>
            </div>
            {progress}
            <Roster party={party} currentUserId={currentUserId} busy={busy}
              remove={leader && !party.hp ? id => act("remove", id) : null} />
            {party.hp ? <>
              <p className="text-xs text-muted mb-3">10 damage per quest. Two players must contribute to win. Deal damage to claim before Monday.</p>
              <button disabled={busy || party.claimed || !won || !mine} className={primary} onClick={() => act("claim")}>
                {party.claimed ? "Weekly reward claimed" : won && mine ? "Claim " + reward + " gems" : reward + " gems · Once per week"}
              </button>
            </> : leader ? <>
              {party.members.length < 4 && (candidates.length ?
                <label className="block min-w-0 text-xs text-brand">Invite a friend
                  <select className="w-full block min-w-0 max-w-full rounded p-2 mt-1 bg-panel text-copy border border-edge"
                    value="" disabled={busy} onChange={e => act("invite", Number(e.target.value))}>
                    <option value="" disabled>Choose a friend…</option>
                    {candidates.map(c => <option key={c.id} value={c.id}>{c.username}</option>)}
                  </select>
                </label> : <p className="text-xs text-brand">No available friends. Add friends in Leaderboard → Manage friends.</p>)}
              <p className="my-3 text-xs text-muted">Start with 2–4 players. Starting locks boss HP and closes pending invites.</p>
              <button className={primary} disabled={busy || count < 2} onClick={() => act("start")}>Start raid</button>
            </> : <p>Waiting for the leader to start the raid.</p>}
            <div className="mt-4 border-t border-line pt-3">
              {confirm ? <>
                <p className="text-xs mb-2">{party.hp ? "Your damage stays. You cannot rejoin or claim here after leaving." : leader ? "Close the lobby for everyone?" : "Leave this lobby?"}</p>
                <button className={secondary} onClick={() => setConfirm(false)}>Stay</button>
                <button className={secondary} disabled={busy} onClick={() => act("leave")}>Confirm</button>
              </> : <button className="text-xs text-muted underline cursor-pointer" onClick={() => setConfirm(true)}>
                {leader && !party.hp ? "Disband party" : "Leave party"}
              </button>}
            </div>
          </div>
        )}
    </section>
  );

  return (
    <>
      <section aria-label="Party Raid" className={social ?
        "quest-surface rounded-lg mb-4 grid items-center gap-4 p-4 md:p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" :
        "quest-surface rounded-sm col-span-full min-w-0 p-3"}>
        <div>
          <div className="flex justify-between gap-2 text-xs font-black uppercase tracking-wide text-brand">
            <h3>Party Raid</h3>
            <span className="text-[10px]">Co-op · 2–4</span>
          </div>
          <div className="flex items-center gap-3 my-2">
            <span className={social ? "w-20 shrink-0" : "w-12 shrink-0"}><RaidArt id={raid?.id} /></span>
            <div className="min-w-0">
              <h4 className={social ? "font-black text-lg" : "font-black text-sm"}>{raid?.name}</h4>
              {raid && <p className="text-xs text-muted">{remaining(raid.deadline)} · {reward} gems</p>}
            </div>
          </div>
          {party?.hp && progress}
          {status && <p className="mt-1 text-xs font-bold text-brand">{status}</p>}
          {raid && <p className="mt-2 text-[11px] text-muted">Next Monday · {raid.next.name}</p>}
        </div>
        <div className={social ? "min-w-0 border-line border-t pt-3 md:border-t-0 md:border-l md:pl-5 md:pt-0" : "mt-2"}>
          {failed ? <p role="alert" className="text-xs">Could not refresh party.</p> : party ? <>
            <div className="flex gap-2 justify-between items-center">
              <h4 className="font-black text-sm wrap-anywhere">{party.name}</h4>
              {social && <span className="text-xs text-brand shrink-0">{count}/4 joined</span>}
            </div>
            {social ? <Roster party={party} currentUserId={currentUserId} onViewPlayer={onViewPlayer} /> :
              <p className="text-xs text-muted wrap-anywhere my-1">
                {party.members.filter(m => m.joined).map(m => m.username).join(" · ")}
              </p>}
          </> : invites.length ? (
            <p className="mb-2 text-sm wrap-anywhere">{invites[0].username} invited you to <strong>{invites[0].name}</strong></p>
          ) : social && state && (
            <div className="mb-3">
              <h4 className="font-black">Team up with friends</h4>
              <p className="text-sm text-muted mt-1">Invite up to three friends. Once the leader starts the raid, each quest deals 10 damage. Parties reset Monday.</p>
            </div>
          )}
          <button type="button" aria-haspopup="dialog" disabled={!state && !failed}
            className={primary + " w-full mt-1"}
            onClick={() => { if (failed) return refresh(); setConfirm(false); setEditing(null); setMessage(""); setOpen(true); }}>
            {actionLabel}
          </button>
        </div>
      </section>
      {open && <QuestDialog title="Party Raid" busy={busy} onClose={() => setOpen(false)}>{content}</QuestDialog>}
    </>
  );
}
