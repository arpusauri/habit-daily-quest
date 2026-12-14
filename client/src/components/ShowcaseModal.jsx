import { useEffect, useId, useRef, useState } from "react";
import { getAchievements } from "./achievements";

const themes = {
  ssr_matrix: "bg-black text-emerald-400",
  ssr_starforge: "bg-gradient-to-br from-slate-950 via-amber-950 to-slate-900 text-amber-200",
  ssr_notepad: "bg-[#FFFBF2] text-stone-800",
  shop_aurora: "bg-gradient-to-br from-slate-950 via-purple-950 to-indigo-950 text-fuchsia-200",
  sr_dark: "bg-slate-900 text-slate-100",
};

const icons = {
  totalQuestsCompleted: "M4 4h16v16H4z M8 12l3 3 5-6",
  activeDays: "M3 5h18v16H3z M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2",
  totalPulls: "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
  cosmeticsCount: "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5m-9 5v10",
  level: "M4 12l8-8 8 8M4 20l8-8 8 8",
  trophy: "M6 3h12v6a6 6 0 0 1-12 0z M6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v6m-5 0h10",
  close: "M6 6l12 12M6 18L18 6",
  stats: "M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z",
  copy: "M9 9h11v12H9zM15 6V3H4v12h2",
};

function Icon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0">
      <path d={icons[name]} />
    </svg>
  );
}

const stats = [
  ["totalQuestsCompleted", "Quests done"],
  ["activeDays", "Active days"],
  ["totalPulls", "Total pulls"],
  ["cosmeticsCount", "Items owned"],
];

function AchievementList({ badges, equipped, onAchievement }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function update(badge, action) {
    if (busy) return;
    setBusy(true);
    setFeedback("");
    try {
      await onAchievement(badge.id, action);
      setFeedback(action === "claim" ? "Reward claimed for " + badge.name : action === "equip" ? badge.name + " equipped" : "Badge removed");
    } catch (error) {
      setFeedback(error.message || "Could not update achievement.");
    } finally {
      setBusy(false);
    }
  }
  const [filter, setFilter] = useState("All");
  const visible = badges.filter(b => filter === "All" || b.unlocked === (filter === "Earned"));
  return (
    <section aria-label="Achievements" className="border-t border-current/15">
      <div className="flex gap-1 p-3">
        {["All", "Earned", "In progress"].map(label => (
          <button type="button" key={label} aria-pressed={filter === label}
            className="cursor-pointer rounded-sm px-2.5 py-2 text-xs font-bold hover:bg-current/5 aria-pressed:bg-[#1e720f] aria-pressed:text-white"
            onClick={() => setFilter(label)}>
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="px-4 pb-2 text-xs font-semibold empty:hidden">{feedback}</p>
      <ul className="max-h-[min(38dvh,20rem)] overflow-y-auto overscroll-contain px-4 pb-2" tabIndex={0} aria-label={filter + " achievements"}>
        {visible.map(b => (
          <li key={b.name} className="flex items-center gap-3 border-t border-current/10 py-2.5">
            <span className={`grid size-9 shrink-0 place-items-center rounded-sm ${b.unlocked ? "bg-[#def6d5] text-[#1e720f]" : "bg-current/5"}`}>
              <Icon name={b.stat} />
            </span>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-1">
                <h3 className="text-sm font-bold">{b.name}</h3>
                <span className="text-xs font-bold tabular-nums">{b.unlocked ? "Earned" : `${b.progress}/${b.goal}`}</span>
              </div>
              <p className="text-xs opacity-80">{b.description}</p>
              {b.record && onAchievement && (
                <>
                  <p className="mt-1 text-[11px] opacity-80">
                    {b.record.unlockedAt ? "Earned " + new Date(b.record.unlockedAt).toLocaleDateString() : "Previously earned"}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
                    {b.record.claimedAt ? <span>Claimed</span> : (
                      <button type="button" disabled={busy} onClick={() => update(b, "claim")}
                        className="min-h-9 cursor-pointer rounded-sm bg-[#1e720f] px-2 text-white hover:bg-green-800 disabled:opacity-50">
                        Claim {b.record.gems ? b.record.gems + " Gems" : b.record.shards + " Shards"}
                      </button>
                    )}
                    <button type="button" disabled={busy} aria-pressed={equipped === b.id}
                      onClick={() => update(b, equipped === b.id ? "unequip" : "equip")}
                      className="min-h-9 cursor-pointer rounded-sm border border-current/30 px-2 hover:bg-current/5 disabled:opacity-50">
                      {equipped === b.id ? "Unequip" : "Equip badge"}
                    </button>
                  </div>
                </>
              )}
              {!b.unlocked && (
                <div className="mt-1.5 h-1 overflow-hidden rounded-sm bg-current/10">
                  <div className="h-full bg-[#51b330]" style={{ width: `${100 * b.progress / b.goal}%` }} />
                </div>
              )}
            </div>
          </li>
        ))}
        {!visible.length && <li className="py-5 text-center text-sm">{filter === "Earned" ? "Complete a quest to earn First steps." : "All achievements earned!"}</li>}
      </ul>
    </section>
  );
}

function PlayerCard({ player, onClose, initialTab, onAchievement }) {
  const id = useId();
  const [tab, setTab] = useState(initialTab);
  const [message, setMessage] = useState("");
  const badges = getAchievements(player);
  const earned = badges.filter(b => b.unlocked);
  const equipped = earned.find(b => b.id === player.equipped_badge);
  const next = !badges[0].unlocked ? badges[0] : badges.filter(b => !b.unlocked)
    .sort((a, b) => b.progress / b.goal - a.progress / a.goal)[0];
  const light = !themes[player.equipped_theme] || player.equipped_theme === "ssr_notepad";
  const nameStyle = {
    shop_crown: "bg-gradient-to-r from-cyan-600 via-fuchsia-500 to-yellow-500 bg-clip-text text-transparent",
    sr_gold: light ? "text-amber-700" : "text-yellow-400",
    r_pink: "font-serif italic text-pink-500",
  }[player.equipped_font];
  const matrix = player.inventory?.includes("ssr_matrix") || player.equipped_theme === "ssr_matrix";

  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(""), 2200);
    return () => clearTimeout(timeout);
  }, [message]);

  function navigateTabs(event) {
    const target = { ArrowLeft: 1 - tab, ArrowRight: 1 - tab, Home: 0, End: 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setTab(target);
    event.currentTarget.children[target].focus();
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(String(player.id));
      setMessage("UID copied");
    } catch {
      setMessage("Copy manually: " + player.id);
    }
  }

  return (
    <div className={themes[player.equipped_theme] || "bg-white text-gray-800"}>
      <header className="flex items-center justify-between gap-2 border-b border-current/15 px-4 py-2">
        <h2 className={`text-xs font-black uppercase tracking-widest ${light ? "text-[#1e720f]" : ""}`}>Player card</h2>
        <button type="button" aria-label="Close player card" onClick={onClose}
          className="grid size-8 cursor-pointer place-items-center rounded-sm hover:bg-current/10">
          <Icon name="close" />
        </button>
      </header>
      <div className="flex items-center gap-3 p-4">
        <div className={`grid size-12 shrink-0 place-items-center rounded-sm border-2 text-xl font-black ${player.equipped_border === "r_blue" ? "border-cyan-400 bg-cyan-950 text-cyan-300" : light ? "border-[#51b330] bg-green-50 text-[#1e720f]" : "border-current/40 bg-current/10"}`}>
          {player.username?.[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <h3 className={`truncate text-lg font-black ${nameStyle || ""}`} title={player.username}>{player.username}</h3>
            <span className="shrink-0 rounded-sm bg-[#1e720f] px-1.5 py-0.5 text-[11px] font-bold text-white">Lv. {player.level || 1}</span>
            {player.leaderboardRank && (
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${light ? "bg-amber-50 text-amber-900" : "bg-white/10 text-amber-200"}`}>
                <Icon name="trophy" />
                {player.board === "streak" ? "Streak" : "Rank"} #{player.leaderboardRank}
              </span>
            )}
          </div>
          {equipped && (
            <div className="mt-1 flex items-center gap-1 text-xs font-bold">
              <Icon name={equipped.stat} />{equipped.name}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 text-xs">
            <button type="button" onClick={copyId} title="Copy UID" aria-label={`Copy UID ${player.id}`}
              className="inline-flex min-h-7 cursor-pointer items-center gap-1 font-semibold underline underline-offset-2 hover:decoration-2">
              UID {player.id} <Icon name="copy" />
            </button>
            <span role="status" className="select-all font-semibold empty:hidden">{message}</span>
            {!message && player.created_at && <span>Joined {new Date(player.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>}
          </div>
        </div>
      </div>
      <div role="tablist" aria-label="Player details" onKeyDown={navigateTabs}
        className="grid grid-cols-2 border-b border-current/15 px-4">
        {["Stats", "Achievements"].map((label, index) => (
          <button key={label} type="button" role="tab"
            id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`}
            aria-selected={tab === index} tabIndex={tab === index ? 0 : -1}
            onClick={() => setTab(index)}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 border-b-[3px] border-transparent text-sm font-bold hover:bg-current/5 aria-selected:border-[#51b330] ${light ? "aria-selected:text-[#1e720f]" : ""}`}>
            <Icon name={index === 0 ? "stats" : "trophy"} />
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel-0`} aria-labelledby={`${id}-tab-0`} hidden={tab !== 0} tabIndex={0}>
        <dl className="grid grid-cols-2 gap-2.5 p-4">
          {stats.map(([stat, label]) => (
            <div key={stat} className="rounded-sm border border-current/15 px-2 py-4 sm:p-5">
              <dt className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
                <Icon name={stat} />{label}
              </dt>
              <dd className={`mt-2 text-2xl font-black tabular-nums sm:text-3xl ${light ? "text-[#1e720f]" : ""}`}>
                {(player[stat] ?? 0).toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div role="tabpanel" id={`${id}-panel-1`} aria-labelledby={`${id}-tab-1`} hidden={tab !== 1}>
        <div className="p-4">
          <div className="flex justify-between text-sm font-bold">
            <span>Earned</span>
            <span className="tabular-nums">{earned.length} / {badges.length}</span>
          </div>
          <div className="my-2 h-1.5 overflow-hidden rounded-sm bg-current/10">
            <div className="h-full bg-[#51b330]" style={{ width: `${100 * earned.length / badges.length}%` }} />
          </div>
          <p className="text-xs">{next ? `Next up · ${next.description} (${next.progress}/${next.goal})` : "All achievements earned!"}</p>
          {matrix && <p className="mt-1 text-xs font-bold">Bonus badge · Limited Hunter</p>}
        </div>
        <AchievementList badges={badges} equipped={player.equipped_badge} onAchievement={onAchievement} />
      </div>
    </div>
  );
}

export default function ShowcaseModal({ userData, onClose, initialTab = 0, onAchievement }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog ref={dialog} aria-label="Player card" onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_1.5rem)] max-w-md overflow-y-auto overscroll-contain rounded-md border border-gray-200/30 bg-white p-0 shadow-xl backdrop:bg-black/55 backdrop:backdrop-blur-sm">
      {userData.loading ? (
        <div className="relative grid h-[25.25rem] place-items-center sm:h-[27.25rem]">
          <button type="button" aria-label="Close player card" onClick={onClose}
            className="absolute top-2 right-4 grid size-8 cursor-pointer place-items-center rounded-sm hover:bg-gray-100">
            <Icon name="close" />
          </button>
          <div role="status" className="grid justify-items-center gap-3 text-sm font-semibold text-[#1e720f]">
            <span aria-hidden="true" className="size-8 rounded-full border-[3px] border-green-100 border-t-[#1e720f] motion-safe:animate-spin" />
            Loading profile...
          </div>
        </div>
      ) : (
        <PlayerCard onAchievement={onAchievement} player={userData} onClose={onClose} initialTab={initialTab} />
      )}
    </dialog>
  );
}
