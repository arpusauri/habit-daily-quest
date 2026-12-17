import { useEffect, useState } from "react";
import PartyPanel from "./PartyPanel";

const action = "shrink-0 whitespace-nowrap rounded-sm bg-action hover:bg-action-hover text-white px-2.5 py-2 font-bold text-xs cursor-pointer disabled:opacity-60 disabled:cursor-default";
const panel = "game-card min-w-0 bg-panel border border-line rounded-md overflow-hidden";
const heading = "flex items-center gap-2 justify-between px-3 py-2 border-b border-line bg-board";

function More({ expanded, toggle, count }) {
  if (count <= 0) return null;
  return (
    <button type="button" aria-expanded={expanded} onClick={toggle}
      className="w-full border-t border-line py-2.5 text-xs font-bold text-brand hover:bg-tint cursor-pointer">
      {expanded ? "Show less" : "Show " + count + " more"}
    </button>
  );
}

export default function SocialSection({ apiUrl, authFetch, currentUserId, onSocialGems, onViewPlayer, revision, refreshTrigger }) {
  const [allFriends, setAllFriends] = useState(false);
  const [allEvents, setAllEvents] = useState(false);
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const refresh = () => setReload(n => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authFetch(apiUrl + "/api/social", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
        setData(result);
        setError("");
        onSocialGems(currentUserId, result.gems);
      } catch {
        if (!controller.signal.aborted) setError("Could not load social activity. Try refreshing.");
      }
    }
    load();
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [apiUrl, authFetch, currentUserId, onSocialGems, revision, refreshTrigger, reload]);

  async function submit(path) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await authFetch(apiUrl + "/api/social/" + path, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage("Cheered " + result.count + (result.count === 1 ? " friend" : " friends") + (result.earned ? " · +" + result.earned + " gems" : ""));
    } catch (err) {
      setMessage(err.message || "Please try again.");
    } finally {
      setBusy(false);
      refresh();
    }
  }

  const partners = data?.partners ?? [];
  const feed = data?.feed ?? [];
  const cheer = p => p.cheered ? (
    <span className="shrink-0 text-xs font-semibold text-muted">✓ Cheered</span>
  ) : (
    <button className="shrink-0 whitespace-nowrap rounded-sm bg-tint text-brand hover:underline px-2.5 py-2 font-bold text-xs cursor-pointer disabled:opacity-60"
      disabled={busy} onClick={() => submit("cheer/" + p.id)}>
      {p.received ? "Cheer back" : "Cheer"}
    </button>
  );
  const name = player => (
    <button className="block max-w-full truncate text-sm font-bold cursor-pointer hover:underline"
      title={player.username} onClick={() => onViewPlayer(player.id)}>{player.username}</button>
  );

  return (
    <div className="mx-auto w-full max-w-5xl p-3 sm:p-5 text-copy">
      <h2 className="sr-only">Social</h2>
      <p role="status" className="text-xs text-brand font-bold mb-3 empty:hidden">{message}</p>
      <PartyPanel social onViewPlayer={onViewPlayer} apiUrl={apiUrl} authFetch={authFetch} currentUserId={currentUserId}
        onSocialGems={onSocialGems} revision={revision} refreshTrigger={refreshTrigger} />
      <div className="grid gap-3 md:gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
        <div className="grid gap-3 min-w-0 grid-cols-1">
          <section className={panel}>
            <header className={heading}>
              <h3 className="text-sm font-black">Daily cheers</h3>
              <button className={action} disabled={!!error || busy || partners.every(p => p.cheered)}
                onClick={() => submit("cheer/all")}>Cheer all</button>
            </header>
            {data && !error && <>
              <details className="border-b border-line px-3 py-2 text-xs">
                <summary className="cursor-pointer text-muted">
                  <strong className="text-brand">{Math.min(5,data.sent)}/5</strong> sending rewards · Daily rules
                </summary>
                <p className="mt-2 leading-relaxed text-muted">Cheer each friend once a day for free. Earn 2 gems for each of the first five sent and 5 for each of the first five received. Resets at midnight.</p>
              </details>
              {!partners.length && <p className="p-3 text-sm text-muted">Use Manage friends to add a player by UID.</p>}
              <ul className="px-3 divide-y divide-line">
                {partners.slice(0, allFriends ? partners.length : 4).map(p => (
                  <li key={p.id} className="flex items-center gap-2 py-2">
                    <span aria-hidden="true" className="grid size-8 place-items-center shrink-0 rounded-full bg-sunken text-brand text-sm font-black">
                      {Array.from(p.username)[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      {name(p)}
                      {p.received && <p className="text-[11px] text-muted">Cheered you today</p>}
                    </div>
                    {cheer(p)}
                  </li>
                ))}
              </ul>
              <More expanded={allFriends} toggle={() => setAllFriends(v => !v)} count={partners.length - 4} />
            </>}
          </section>
        </div>
        <section className={panel}>
          <header className={heading}>
            <h3 className="text-sm font-black">Friend activity</h3>
            <span className="ml-auto text-xs text-muted">Last 7 days</span>
            <button className="size-8 grid place-items-center rounded hover:bg-tint text-brand cursor-pointer"
              aria-label="Refresh activity and cheers" title="Refresh activity and cheers" onClick={refresh}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7" />
              </svg>
            </button>
          </header>
          {error ? <p role="alert" className="p-3 text-sm">{error}</p> : !data ?
            <p className="p-3 text-sm text-muted">Loading…</p> : !feed.length ?
              <p className="p-4 text-sm text-muted">Perfect Days, level ups and boss victories will appear here.</p> :
              <>
                <ul className="px-3 divide-y divide-line">
                  {feed.slice(0, allEvents ? feed.length : 5).map((event,index) => (
                    <li key={event.id + "-" + index} className="flex items-center gap-2 py-2.5">
                      <span aria-hidden="true" className="hidden sm:grid size-8 place-items-center shrink-0 rounded-md bg-tint font-black text-brand">
                        {event.boss ? "★" : event.perfect ? "✓" : "↑"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          {name(event)}
                          <time className="text-[11px] text-muted" dateTime={event.day}>{event.day === data.today ? "Today" : event.day}</time>
                        </div>
                        <p className="text-xs leading-relaxed text-muted">{[event.perfect && "Perfect Day", event.level && "Level " + event.level,
                          event.boss && "Defeated " + event.boss].filter(Boolean).join(" · ")}</p>
                      </div>
                      {cheer(partners.find(p => p.id === event.id) ?? event)}
                    </li>
                  ))}
                </ul>
                <More expanded={allEvents} toggle={() => setAllEvents(v => !v)} count={feed.length - 5} />
              </>}
        </section>
      </div>
    </div>
  );
}
