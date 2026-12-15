import { useEffect, useState } from "react";
import QuestDialog from "./QuestDialog";

const tabs = { received: "Received", sent: "Sent", friends: "Friends" };
const feedback = {
  request: "Request sent.", accept: "Friend added.", decline: "Request declined.",
  cancel: "Request canceled.", remove: "Friend removed.",
};
const primary = "rounded-sm px-3 py-2 bg-action hover:bg-action-hover text-white text-xs font-bold cursor-pointer disabled:opacity-50";
const secondary = "rounded-sm px-3 py-2 bg-sunken hover:bg-edge text-copy text-xs font-bold cursor-pointer disabled:opacity-50";

export default function FriendManager({ apiUrl, authFetch, currentUserId, onChange, onViewPlayer }) {
  const [open, setOpen] = useState(false);
  const [connections, setConnections] = useState([]);
  const [tab, setTab] = useState("received");
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authFetch(apiUrl + "/api/friends", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setConnections(data.connections);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [apiUrl, authFetch, revision, currentUserId]);

  const rows = status => connections.filter(p => p.status === status);
  const incoming = rows("received").length;

  async function act(id, action) {
    if (busy) return;
    setBusy(true);
    setConfirmId(null);
    setMessage("");
    try {
      const response = await authFetch(apiUrl + "/api/friends/" + id + "/" + action, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage(feedback[action]);
      if (action === "request") { setUid(""); setTab("sent"); }
      if (action === "accept") setTab("friends");
      if (action === "accept" || action === "remove") onChange();
    } catch (error) {
      setMessage(error.message || "Could not save changes. Try again.");
    } finally {
      setBusy(false);
      refresh();
    }
  }

  return (
    <>
      <button type="button" className={primary} aria-haspopup="dialog" onClick={() => {
        setOpen(true);
        setTab(incoming ? "received" : "friends");
        setConfirmId(null);
        setMessage("");
        refresh();
      }}>
        Manage<span className="max-sm:sr-only"> friends</span>{incoming > 0 && <span className="ml-2 rounded-full bg-white text-brand px-1.5">{incoming}</span>}
      </button>
      {open && (
        <QuestDialog title="Manage friends" onClose={() => setOpen(false)}>
          <div className="p-4 sm:p-5">
            <h2 className="font-black text-lg">Friends</h2>
            <p className="text-xs text-muted">Your UID · {currentUserId}</p>
            <form className="flex items-center gap-2 mt-4" onSubmit={event => {
              event.preventDefault();
              act(uid, "request");
            }}>
              <input aria-label="Player UID" placeholder="Player UID" required
                inputMode="numeric" pattern="[1-9][0-9]{0,9}" maxLength={10} value={uid}
                onChange={event => setUid(event.target.value.trim())}
                className="min-w-0 flex-1 text-sm border border-edge rounded-sm px-3 py-2 bg-board text-copy" />
              <button disabled={busy} className={primary}>Send request</button>
            </form>
            <p className="text-xs text-muted mt-2">Friends share co-op progress, level ups, Perfect Days and boss victories. Habit names stay private.</p>
            <div className="flex flex-wrap gap-1 mt-4">
              {Object.entries(tabs).map(([key, label]) => (
                <button key={key} aria-pressed={tab === key}
                  className="rounded px-2 py-2 text-xs font-bold text-muted cursor-pointer aria-pressed:bg-tint aria-pressed:text-brand"
                  onClick={() => { setTab(key); setConfirmId(null); setMessage(""); }}>
                  {label} {rows(key).length}
                </button>
              ))}
            </div>
            <p role="status" className="mt-2 text-sm font-semibold text-brand">{message}</p>
            {loading ? <p className="py-6 text-center text-muted text-sm">Loading…</p>
              : failed ? <p role="alert" className="my-4 text-sm">Could not load friends. <button className={secondary} onClick={refresh}>Retry</button></p>
              : rows(tab).length === 0 ? (
                <p className="py-6 text-center text-muted text-sm">
                  {tab === "friends" ? "Enter a player’s UID above to add your first friend." :
                    tab === "sent" ? "No outstanding requests." : "No new requests."}
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {rows(tab).map(player => (
                    <li key={player.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <button className="text-left min-w-0 cursor-pointer" onClick={() => {
                        setOpen(false);
                        onViewPlayer(player.id);
                      }}>
                        <span className="block truncate text-sm font-bold hover:underline">{player.username}</span>
                        <span className="block text-xs text-muted">Lv. {player.level} · UID {player.id}</span>
                      </button>
                      <div className="flex gap-1 flex-wrap">
                        {tab === "received" ? <>
                          <button disabled={busy} className={primary} onClick={() => act(player.id, "accept")}>Accept</button>
                          <button disabled={busy} className={secondary} onClick={() => act(player.id, "decline")}>Decline</button>
                        </> : tab === "sent" ?
                          <button disabled={busy} className={secondary} onClick={() => act(player.id, "cancel")}>Cancel request</button>
                          : confirmId === player.id ? <>
                            <button disabled={busy} className={secondary} onClick={() => setConfirmId(null)}>Keep</button>
                            <button disabled={busy} className={primary} onClick={() => act(player.id, "remove")}>Confirm removal</button>
                          </> :
                          <button disabled={busy} className={secondary} onClick={() => setConfirmId(player.id)}>Remove</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            <button className="text-xs font-bold text-brand cursor-pointer underline underline-offset-4"
              disabled={busy} onClick={() => { refresh(); onChange(); }}>Refresh friends</button>
          </div>
        </QuestDialog>
      )}
    </>
  );
}
