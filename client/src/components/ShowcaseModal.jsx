import { useEffect, useId, useRef, useState } from "react";
import ProfileEditor from "./ProfileEditor";
import Companion from "./Companion";
import { Landscape, Portrait } from "./ProfileArt";
import { getAchievements } from "./achievements";


const icons = {
  edit: "M15 5l4 4M4 20l4-1L21 6l-3-3L5 16z",
  totalQuestsCompleted: "M4 4h16v16H4z M8 12l3 3 5-6",
  bossWins: "M3 6l5 4 4-7 4 7 5-4-2 12H5z M6 21h12",
  bossRun: "M4 5h16v15H4z M8 3v4m8-4v4M4 10h16m-12 5 3 2 5-5",
  bossDamage: "M14 2 4 14h7l-1 8 10-13h-7z",
  bossNature: "M4 19C1 7 11 6 20 3c0 12-5 19-16 16Zm-1 2L15 9m-6 6V9m0 6h6",
  bossFire: "M13 2c0 7-8 7-6 13L4 12c-2 6 3 10 8 10s10-5 7-12l-2 3c1-4-1-8-4-11Zm-1 12-2 5 2 3 2-3Z",
  bossIce: "M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4M20 13l-4 1 1 4",
  bossDarkness: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11ZM17 2v7m-3-3h6",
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
            className="cursor-pointer rounded-sm px-2.5 py-2 text-xs font-bold hover:bg-current/5 aria-pressed:bg-[var(--ink)] aria-pressed:text-white"
            onClick={() => setFilter(label)}>
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="px-4 pb-2 text-xs font-semibold empty:hidden">{feedback}</p>
      <ul className="px-4 pb-2" aria-label={filter + " achievements"}>
        {visible.map(b => (
          <li key={b.name} className="flex items-center gap-3 border-t border-current/10 py-2.5">
            <span className={`grid size-9 shrink-0 place-items-center rounded-sm ${b.unlocked ? "bg-tint text-brand" : "bg-current/5"}`}>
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
                        className="min-h-9 cursor-pointer rounded-sm bg-[var(--ink)] px-2 text-white hover:bg-action-hover disabled:opacity-50">
                        Claim {b.record.gems ? b.record.gems + " Gems" : b.record.shards + " Shards"}
                      </button>
                    )}
                    <button type="button" disabled={busy || (equipped.length === 3 && !equipped.includes(b.id))} aria-pressed={equipped.includes(b.id)}
                      onClick={() => update(b, equipped.includes(b.id) ? "unequip" : "equip")}
                      className="min-h-9 cursor-pointer rounded-sm border border-current/30 px-2 hover:bg-current/5 disabled:opacity-50">
                      {equipped.includes(b.id) ? "Unequip" : equipped.length === 3 ? "3/3 pinned" : "Equip badge"}
                    </button>
                  </div>
                </>
              )}
              {!b.unlocked && (
                <div className="mt-1.5 h-1 overflow-hidden rounded-sm bg-current/10">
                  <div className="h-full bg-[var(--highlight)]" style={{ width: `${100 * b.progress / b.goal}%` }} />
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

function PlayerCard({ player, onClose, initialTab, onAchievement, onSave, draft, setDraft, busy, setBusy }) {
  const id = useId();
  const [tab, setTab] = useState(initialTab);
  const [message, setMessage] = useState("");
  const badges = getAchievements(player);
  const earned = badges.filter(b => b.unlocked);
  const profile = draft?.profile ?? player.profile ?? {};
  const pins = draft?.pins ?? [player.equipped_badge, player.badge_two, player.badge_three].filter(Boolean);
  const theme = player.equipped_theme || "default";
  const equipped = pins.map(pin => earned.find(b => b.id === pin)).filter(Boolean);
  const next = !badges[0].unlocked ? badges[0] : badges.filter(b => !b.unlocked)
    .sort((a, b) => b.progress / b.goal - a.progress / a.goal)[0];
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
    <div data-game-theme={theme} className="profile-card">
      <header className="sticky top-0 z-20 flex h-12 items-center justify-between gap-2 border-b border-current/15 bg-panel px-4">
        <h2 className="text-xs font-black uppercase tracking-widest text-brand">{draft ? "Live preview" : "Player card"}</h2>
        <button type="button" disabled={busy} aria-label={draft ? "Cancel editing" : "Close player card"} onClick={draft ? () => setDraft(null) : onClose}
          className="grid size-8 cursor-pointer place-items-center rounded-sm hover:bg-current/10">
          <Icon name="close" />
        </button>
      </header>
      {profile.banner && <div className="h-20 sm:h-24"><Landscape banner={profile.banner} /></div>}
      <div className="flex items-center gap-3 px-4 py-5 sm:gap-4 sm:px-6 sm:py-6">
        <div data-frame={player.equipped_border}
          className="profile-frame grid size-12 shrink-0 place-items-center rounded-sm text-xl sm:size-16 sm:text-2xl font-black">
          <Portrait avatar={profile.avatar} username={player.username} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <h3 data-font={player.equipped_font} className="player-name truncate text-lg font-black sm:text-xl" title={player.username}>{player.username}</h3>
            <span className="shrink-0 rounded-sm bg-[var(--ink)] px-1.5 py-0.5 text-[11px] font-bold text-white">Lv. {player.level || 1}</span>
            {player.leaderboardRank && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-tint px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-brand">
                <Icon name="trophy" />
                {player.board?.startsWith("friends-") && "Friends · "}
                {player.board?.endsWith("streak") ? "Streak" : "Rank"} #{player.leaderboardRank}
              </span>
            )}
          </div>
          {profile.title && <p className="text-xs font-bold tracking-wide">{profile.title}</p>}
          <div className="flex flex-wrap items-center gap-x-3 text-xs">
            <button type="button" onClick={copyId} title="Copy UID" aria-label={`Copy UID ${player.id}`}
              className="inline-flex min-h-7 cursor-pointer items-center gap-1 font-semibold underline underline-offset-2 hover:decoration-2">
              UID {player.id} <Icon name="copy" />
            </button>
            <span role="status" className="select-all font-semibold empty:hidden">{message}</span>
            {!message && player.created_at && <span>Joined {new Date(player.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>}
          </div>
        </div>
        {onSave && player.profileOptions && !draft && (
          <button type="button" aria-label="Edit profile" title="Edit profile"
            className="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded border border-edge bg-panel px-2 text-xs font-bold text-brand hover:bg-tint sm:px-3"
            onClick={() => {
              const { avatar, banner, title, bio } = profile;
              setDraft({ profile: { avatar, banner, title, bio }, pins });
            }}>
            <Icon name="edit" />
            <span className="hidden sm:inline">Edit profile</span>
          </button>
        )}
      </div>
      {player.profile?.companion && <div className="px-4 sm:px-6"><Companion player={player} /></div>}
      {profile.bio && <p className="-mt-1 px-4 pb-4 sm:px-6 text-sm [overflow-wrap:anywhere]" dir="auto">{profile.bio}</p>}
      {equipped.length > 0 && (
        <ul aria-label="Pinned achievements" className="flex flex-wrap gap-2 px-4 pb-4 sm:px-6">
          {equipped.map(b => (
            <li key={b.id} className="flex items-center gap-1 rounded-sm border border-current/15 bg-tint px-2 py-1.5 text-xs font-bold">
              <Icon name={b.stat} />{b.name}
            </li>
          ))}
        </ul>
      )}
      {draft ? (
        <ProfileEditor busy={busy} setBusy={setBusy} player={player} draft={draft} setDraft={setDraft} badges={badges}
          onCancel={() => setDraft(null)} onSave={async changes => {
            await onSave(changes);
            setDraft(null);
          }} />
      ) : (
        <>
          <div role="tablist" aria-label="Player details" onKeyDown={navigateTabs}
                className="sticky top-12 z-10 grid grid-cols-2 border-b border-current/15 bg-panel px-4">
            {["Stats", "Achievements"].map((label, index) => (
              <button key={label} type="button" role="tab"
                id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`}
                aria-selected={tab === index} tabIndex={tab === index ? 0 : -1}
                onClick={() => setTab(index)}
                className="flex min-h-12 cursor-pointer items-center justify-center gap-1.5 border-b-[3px] border-transparent text-sm font-bold hover:bg-current/5 aria-selected:border-highlight aria-selected:text-brand">
                <Icon name={index === 0 ? "stats" : "trophy"} />
                {label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`${id}-panel-0`} aria-labelledby={`${id}-tab-0`} hidden={tab !== 0} tabIndex={0}>
            <dl className="grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-6">
              {stats.map(([stat, label]) => (
                <div key={stat} className="game-card rounded border border-line bg-panel px-2 py-4 sm:p-6">
                  <dt className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
                    <Icon name={stat} />{label}
                  </dt>
                  <dd className="mt-2 text-2xl font-black tabular-nums text-brand sm:text-3xl">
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
                <div className="h-full bg-[var(--highlight)]" style={{ width: `${100 * earned.length / badges.length}%` }} />
              </div>
              <p className="text-xs">{next ? `Next up · ${next.description} (${next.progress}/${next.goal})` : "All achievements earned!"}</p>
              {matrix && <p className="mt-1 text-xs font-bold">Bonus badge · Limited Hunter</p>}
            </div>
            <AchievementList badges={badges} equipped={pins} onAchievement={onAchievement} />
          </div>
        </>
      )}
    </div>
  );
}

export default function ShowcaseModal({ userData, onClose, initialTab = 0, onAchievement, onSave }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog ref={dialog} aria-label="Player card" onCancel={event => {
        if (draft) {
          event.preventDefault();
          if (!busy) setDraft(null);
        } else onClose();
      }}
      onClick={event => { if (!draft && event.target === event.currentTarget) onClose(); }}
      className="player-dialog fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%_-_1rem)] max-w-[33rem] overflow-y-auto overscroll-contain scroll-pt-28 scroll-pb-20 rounded-md border border-line bg-panel p-0 text-copy shadow-xl backdrop:bg-black/55 backdrop:backdrop-blur-sm">
      {userData.loading ? (
        <div className="relative grid h-[26.125rem] place-items-center sm:h-[31.375rem]">
          <button type="button" aria-label="Close player card" onClick={onClose}
            className="absolute top-2 right-4 grid size-8 cursor-pointer place-items-center rounded-sm hover:bg-sunken">
            <Icon name="close" />
          </button>
          <div role="status" className="grid justify-items-center gap-3 text-sm font-semibold text-brand">
            <span aria-hidden="true" className="size-8 rounded-full border-[3px] border-edge border-t-brand motion-safe:animate-spin" />
            Loading profile...
          </div>
        </div>
      ) : (
        <PlayerCard busy={busy} setBusy={setBusy} onSave={onSave} draft={draft} setDraft={setDraft} onAchievement={onAchievement} player={userData} onClose={onClose} initialTab={initialTab} />
      )}
    </dialog>
  );
}
