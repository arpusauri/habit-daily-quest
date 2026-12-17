import { Fragment, useEffect, useRef, useState } from "react";
import QuestDialog from "./QuestDialog";
import QuestEditor, { QuestOptions } from "./QuestEditor";
import WeeklyBoss from "./WeeklyBoss";
import PartyPanel from "./PartyPanel";
import Companion from "./Companion";
import MonthlyChallenge from "./MonthlyChallenge";
import { categories } from "./categories";
import StreakIcon from "../assets/icons/check.svg?react";

const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const everyDay = [1, 2, 3, 4, 5, 6, 7];
const weeklyLabel = target => `${target} ${target === 1 ? "day" : "days"}/week`;
const describe = days => days.length === 7 ? "Every day" : days.map(day => labels[day - 1]).join(" · ");

function WeeklyProgress({ goal, weekday }) {
  const count = goal.days.length;
  const left = goal.target - count;
  const available = 8 - weekday - Number(goal.days.includes(weekday));
  return <div className="w-full mt-3">
    <div className="flex gap-3 items-center">
      <progress aria-label="Weekly goal progress" max={goal.target} value={count}
        className="flex-1 w-0 h-2 accent-[var(--action)]" />
      <span className="text-xs font-black text-brand tabular-nums">{count}/{goal.target} {goal.target === 1 ? "day" : "days"}</span>
    </div>
    <div className="grid grid-cols-7 gap-1 mt-2">
      {labels.map((label, i) => {
        const cleared = goal.days.includes(i + 1);
        return <span key={label} aria-current={i + 1 === weekday ? "date" : undefined}
          className={`text-center rounded-sm border text-[10px] sm:text-xs font-bold py-1 aria-[current=date]:border-highlight
            ${cleared ? "bg-action text-white border-action" : "bg-sunken text-muted border-transparent"}`}>
          {label}{cleared && " ✓"}
        </span>;
      })}
    </div>
    {left > available && <p className="text-xs mt-2 text-muted">Too few days left to reach this target. Each clear still earns rewards.</p>}
    {goal.nextTarget && <p className="text-xs mt-2 text-brand">From Monday · {weeklyLabel(goal.nextTarget)}</p>}
  </div>;
}

function Missions({ progress }) {
  return (
    <section className="game-card border border-line bg-panel rounded-sm p-4">
      <div className="flex flex-wrap justify-between items-center gap-1 mb-3 max-lg:pr-8">
        <h2 className="text-sm font-black uppercase tracking-wide">Weekly missions</h2>
        <span className="text-xs text-muted">Auto-awarded · Resets Monday ({progress.zone})</span>
      </div>
      <div className="grid gap-4">
        {progress.weekly.map(({ id, name, count, goal, paid, gems }) => (
          <div key={id}>
            <div className="flex justify-between gap-1 text-xs font-bold">
              <span>{name}</span><span className="text-brand">{paid ? "✓ " : "+"}{gems} gems</span>
            </div>
            <div className="flex gap-2 items-center mt-1">
              <progress className="h-2 flex-1 w-0 accent-[var(--action)]" aria-label={name}
                value={Math.min(count, goal)} max={goal} />
              <span className="text-xs text-muted tabular-nums">{Math.min(count, goal)}/{goal}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DeleteQuestDialog({ habit, deleteHabit, archiveHabit, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete(archive) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (archive) await archiveHabit(habit.id, true);
      else await deleteHabit(habit.id);
      onClose();
    } catch {
      setError("Couldn’t update this quest. Please try again.");
      setBusy(false);
    }
  }

  return (
    <QuestDialog title="Delete quest?" onClose={onClose} busy={busy}>
      <section className="quest-surface rounded-lg p-5 sm:p-6">
        <header className="flex items-center gap-3 pr-8">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-danger/10 text-danger">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
            </svg>
          </span>
          <h2 className="text-lg font-black">Delete quest?</h2>
        </header>
        <p className="my-4 rounded-md border border-line bg-panel p-3 font-bold wrap-anywhere">{habit.name}</p>
        <p className="text-sm text-muted">Deleting removes the quest, its streak and its detailed history permanently. Daily totals stay intact.</p>
        <button type="button" disabled={busy} onClick={() => confirmDelete(true)}
          className="text-sm mt-3 text-brand underline font-bold cursor-pointer">Archive instead and keep history</button>
        {error && <p role="alert" className="mt-3 text-sm font-bold text-danger">{error}</p>}
        <div className="mt-5 grid grid-cols-2 gap-3 text-sm font-bold">
          <button type="button" disabled={busy} onClick={onClose}
            className="rounded-md border border-edge bg-panel px-2 py-2.5 hover:bg-sunken cursor-pointer disabled:opacity-50">Cancel</button>
          <button type="button" disabled={busy} onClick={() => confirmDelete(false)}
            className="rounded-md bg-danger text-panel px-2 py-2.5 hover:brightness-95 cursor-pointer disabled:opacity-60">
            {busy ? "Saving…" : "Delete quest"}
          </button>
        </div>
      </section>
    </QuestDialog>
  );
}

const QuestSection = ({
  partyProps,
  player,
  claimBoss,
  claimMonthly,
  saveCompanion,
  habits,
  progress,
  showWeekly,
  focusMode,
  saveQuest,
  loadReminderStatus,
  newHabitName,
  setNewHabitName,
  addHabit,
  creatingHabit,
  pendingClears,
  reordering,
  completeHabit,
  deleteHabit,
  archiveHabit,
  onReorderHabits,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [adventureOpen, setAdventureOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const nameInput = useRef(null);
  useEffect(() => {
    if (addOpen) nameInput.current?.focus();
  }, [addOpen]);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const pendingDelete = habits.find(habit => habit.id === deleteId);
  const [draggedHabit, setDraggedHabit] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef(null);
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(player.starterQuestsAdded ? "all" : "today");
  const [draft, setDraft] = useState({});
  const { repeat = "Every day", category = "General", days = everyDay, target = 3, description = "" } = draft;
  const flexible = repeat === "Weekly target";
  const [editing, setEditing] = useState(null);
  const isDue = h => !h.weekly && (!progress || (h.weekdays ?? everyDay).includes(progress.weekday));

  const handleDragStart = (e, habit) => {
    setDraggedHabit(habit);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (e, targetHabit) => {
    e.preventDefault();
    setDragOverIndex(null);

    if (!draggedHabit || draggedHabit.id === targetHabit.id || !!draggedHabit.weekly !== !!targetHabit.weekly) {
      setDraggedHabit(null);
      return;
    }

    const draggedIndex = habits.findIndex((h) => h.id === draggedHabit.id);
    const targetIndex = habits.findIndex((h) => h.id === targetHabit.id);

    if (draggedIndex < 0 || targetIndex < 0 || reordering) return;
    const newHabits = [...habits];
    newHabits.splice(draggedIndex, 1);
    newHabits.splice(targetIndex, 0, habits[draggedIndex]);

    if (onReorderHabits) {
      onReorderHabits(newHabits);
    }

    setDraggedHabit(null);
  };

  const handleDragEnd = () => {
    setDraggedHabit(null);
    setDragOverIndex(null);
  };

  const visible = habits.filter((habit) => {
    if (statusFilter !== "all" && !habit.weekly && !isDue(habit)) return false;
    if (
      searchQuery &&
      !habit.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    const cleared = habit.is_completed || habit.weekly?.met;
    if (statusFilter === "active" && cleared) return false;
    if (statusFilter === "completed" && !cleared) return false;
    return true;
  });

  const weekly = visible.filter(h => h.weekly);
  const filteredHabits = [...visible.filter(h => !h.weekly), ...weekly];
  const due = habits.filter(isDue);
  const completedToday = due.filter(h => h.is_completed).length;

  const missions = showWeekly && progress?.weekly;
  const hasExtras = !focusMode && (player.boss || missions || partyProps || progress?.monthly);
  const sidebar = hasExtras && !collapsed;
  const companion = !focusMode && saveCompanion;
  const mobileAdventure = adventureOpen && Boolean(hasExtras || companion);
  const rewardReady = (player.boss?.hp && player.boss.damage >= player.boss.hp && !player.boss.claimed) ||
    (progress?.monthly && !progress.monthly.claimed && progress.monthly.activeDays.length >= progress.monthly.goal);

  return (
    <div className={`w-full mx-auto px-2 sm:px-5 pt-2 sm:pt-5 pb-4 lg:pb-12 ${sidebar ? "max-w-6xl" : "max-w-5xl"}`}>
      <div className={`grid gap-3 sm:gap-5 items-start ${sidebar ? "lg:grid-cols-[minmax(0,2.1fr)_minmax(18rem,1fr)]" : ""}`}>
        <section className="min-w-0" aria-label="Quest board">
          <div className="lg:hidden flex items-center gap-1 mb-2 text-copy">
            <div role="group" aria-label="Board view" className="flex items-center gap-1 mr-auto text-sm max-[360px]:text-xs font-bold">
              <button type="button" aria-pressed={!mobileAdventure} onClick={() => setAdventureOpen(false)}
                className="min-h-11 px-2 border-b-2 border-transparent text-muted aria-pressed:border-brand aria-pressed:text-brand">
                Quests <span className="text-xs tabular-nums" aria-live="polite">{filteredHabits.length}</span>
              </button>
              {(hasExtras || companion) && <button type="button" aria-pressed={mobileAdventure}
                onClick={() => setAdventureOpen(true)}
                className="min-h-11 px-2 border-b-2 border-transparent text-muted aria-pressed:border-brand aria-pressed:text-brand">
                Adventure
                {!!rewardReady && <span className="inline-block align-middle ml-1 size-2 rounded-full bg-highlight">
                  <span className="sr-only">Reward ready</span>
                </span>}
              </button>}
            </div>
            {!mobileAdventure && <>
              <button type="button" aria-label={searchOpen ? "Close search" : "Search quests"}
                aria-expanded={searchOpen} aria-controls="quest-search"
                className="grid place-items-center size-11 text-muted"
                onClick={() => { if (searchOpen) setSearchQuery(""); setSearchOpen(!searchOpen); }}>
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  {searchOpen ? <path d="M5 5l14 14M19 5 5 19" /> :
                    <><circle cx="10" cy="10" r="6" /><path d="M15 15l6 6" /></>}
                </svg>
              </button>
              <button type="button" aria-controls="new-quest" aria-expanded={addOpen} disabled={creatingHabit}
                className="min-h-10 px-3 rounded-md text-xs font-bold bg-action text-white whitespace-nowrap"
                onClick={() => setAddOpen(!addOpen)}>{addOpen ? "Close" : "+ Add"}</button>
            </>}
          </div>
          {companion && <div className={mobileAdventure ? "" : "max-lg:hidden"}>
            <Companion key={player.id} player={player} onSave={saveCompanion} />
          </div>}
          <div className={mobileAdventure ? "max-lg:hidden" : ""}>
          {/* Top Bar: Search + Filter */}
          <div className="lg:flex items-center gap-3 lg:mb-4">
            <div id="quest-search" className={`relative max-lg:mb-2 lg:flex-1 ${searchOpen || searchQuery ? "" : "max-lg:hidden"}`}>
              <input
                ref={searchInput}
                aria-label="Search quests"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search quests..."
                className="w-full pl-3 pr-10 py-2 text-sm border rounded-sm focus:outline-none focus:ring-2 bg-panel text-copy placeholder-muted border-edge focus:ring-highlight focus:border-highlight"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(""); searchInput.current?.focus(); }}
                  aria-label="Clear search" className="absolute right-0 top-1/2 -translate-y-1/2 size-9 text-xs text-muted hover:text-copy"
                >
                  ✕
                </button>
              )}
            </div>

            <div
              className="hidden lg:flex border rounded-sm p-1 bg-sunken border-line"
            >
              {["today", "active", "completed", "all"].map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={statusFilter === f}
                  onClick={() => setStatusFilter(f)}
                  className={`flex-1 whitespace-nowrap px-1 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold rounded-sm capitalize transition-all cursor-pointer ${
                    statusFilter === f ? "bg-action text-white" : "text-muted hover:text-copy"
                  }`}
                >
                  {f === "all" ? <>All<span className="hidden sm:inline"> quests</span></> : f}
                </button>
              ))}
            </div>
          </div>

          {/* Board Column */}
          <div className="lg:border lg:rounded-sm lg:bg-board border-line">
            {/* Column Header */}
            <div
              className="flex flex-wrap items-center gap-2 px-1 lg:px-4 lg:py-3 lg:border-b lg:bg-sunken border-line"
            >
              <select aria-label="Filter quests" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                className="lg:hidden min-h-10 text-sm font-bold text-copy bg-panel rounded-md px-1">
                <option value="today">Today</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="all">All quests</option>
              </select>
              <h2
                className="max-lg:sr-only text-sm font-black uppercase tracking-wide text-copy"
              >
                {statusFilter === "all" ? "All" : progress ? labels[progress.weekday - 1] : "Daily"} Quests
              </h2>
              <span
                aria-live="polite"
                className="hidden text-white text-[10px] font-bold min-w-5 px-1 h-5 rounded-full lg:flex items-center justify-center bg-action"
              >
                {filteredHabits.length}
                <span className="sr-only"> quests shown</span>
              </span>
              <span className="ml-auto text-[11px] sm:text-xs font-bold text-brand">
                {progress?.perfect.paid ? <>✓ Perfect Day · 10 gems<span className="max-lg:sr-only"> earned</span></> :
                  due.length ? <>Perfect Day · {completedToday}/{due.length}<span className="max-lg:sr-only"> · +10 gems</span></> : "No fixed quests today"}
              </span>
              {hasExtras && (
                <button type="button" aria-expanded={sidebar}
                  className="hidden lg:inline-flex border-l border-edge pl-3 ml-1 cursor-pointer text-xs font-bold text-muted hover:text-brand"
                  onClick={() => setCollapsed(value => !value)}>
                  {sidebar ? "Hide adventure ›" : "‹ Show adventure"}
                </button>
              )}
            </div>

            {due.length > 0 && (
              <progress aria-label="Today's completed quests" value={completedToday} max={due.length}
                className="block h-1 lg:h-1.5 w-full accent-[var(--action)]" />
            )}

            {/* Add Quest Row */}
            <form
              id="new-quest" className={addOpen ? "max-lg:mt-2" : "max-lg:hidden"}
              onSubmit={async event => {
                event.preventDefault();
                const schedule = repeat === "Specific days" ? days : everyDay;
                const options = event.currentTarget.querySelector("details");
                if (!await addHabit(schedule, category, flexible ? target : null, description, draft.reminderTime ?? null)) return;
                setStatusFilter(current => current === "all" || !isDue({ weekdays: schedule }) ? "all" : "today");
                setSearchQuery("");
                setSearchOpen(false);
                setAddOpen(false);
                setDraft({});
                options.open = false;
              }}
            >
              <fieldset disabled={creatingHabit} aria-busy={creatingHabit}
                className="min-w-0 grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 sm:gap-2 items-center p-2 sm:p-3 border-b bg-panel border-line"
              >
                <input
                  ref={nameInput}
                  type="text"
                  aria-label="Quest name"
                  value={newHabitName}
                  onChange={(e) => setNewHabitName(e.target.value)}
                  placeholder="New quest..."
                  maxLength={255}
                  className="flex-1 min-w-0 px-3 py-2 text-sm border rounded-sm focus:outline-none focus:ring-2 bg-panel text-copy placeholder-muted border-edge focus:ring-highlight focus:border-highlight"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-black text-white transition-all rounded-sm shrink-0 cursor-pointer bg-action hover:bg-action-hover active:scale-95"
                >
                  {creatingHabit ? "Saving..." : "Add Quest"}
                </button>
                <details className="col-span-full w-full max-w-md">
                  <summary className="text-xs font-semibold text-muted cursor-pointer">
                    <span className="text-brand">Quest options</span> &middot; {flexible ? weeklyLabel(target) : repeat === "Specific days" ? describe(days) : repeat} &middot; {category}
                  </summary>
                  <QuestOptions draft={draft} onChange={setDraft} progress={progress} loadReminderStatus={loadReminderStatus} />
                </details>
              </fieldset>
            </form>

            {/* Habits List */}
            <div className="pt-2 lg:p-4 space-y-1.5 lg:space-y-3">
              {filteredHabits.length === 0 ? (
                <div
                  className="p-6 text-center border border-dashed rounded-sm text-sm border-edge text-muted"
                >
                  {habits.length === 0
                    ? "No quests yet. Add one to get started!"
                    : !due.length && statusFilter === "today" && !searchQuery
                      ? "No quests today. Open All quests to edit your schedule."
                      : "No quests match your search or filter."}
                </div>
              ) : (
                filteredHabits.map((habit, index) => {
                  const goal = habit.weekly;
                  const expanded = expandedId === habit.id;
                  const finished = goal ? goal.met : habit.is_completed;
                  // Menentukan state background dan border item
                  let itemClasses;
                  if (draggedHabit?.id === habit.id) {
                    itemClasses = `opacity-50 bg-sunken border-line`;
                  } else if (dragOverIndex === index) {
                    itemClasses = `bg-tint border-l-highlight border-line`;
                  } else if (finished) {
                    itemClasses = `bg-board border-l-edge border-line`;
                  } else {
                    itemClasses = `bg-panel border-l-highlight border-line`;
                  }

                  return (
                    <Fragment key={habit.id}>
                    {habit === weekly[0] && (
                      <header className="flex flex-wrap items-center justify-between gap-2 pt-3 lg:pt-4 lg:border-t border-line text-copy">
                        <h3 className="text-sm font-black uppercase tracking-wide">
                          Weekly goals <span className="text-brand">{weekly.filter(h => h.weekly.met).length}/{weekly.length}</span>
                        </h3>
                        <span className="text-xs text-muted">Resets Monday · {progress?.weekday === 7 ? "Last day" : `${8 - progress?.weekday} days left`}</span>
                      </header>
                    )}
                    <div
                      draggable={!reordering && editing?.id !== habit.id}
                      onDragStart={(e) => handleDragStart(e, habit)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, habit)}
                      onDragEnd={handleDragEnd}
                      className={`game-card p-2 lg:p-5 border-l-4 border rounded-md lg:rounded-sm flex flex-wrap justify-between items-center transition-all lg:cursor-move ${itemClasses}`}
                    >
                      <div className="max-lg:contents text-left flex-1 min-w-0">
                        <div className="relative flex-1 min-w-0 max-lg:min-h-11 max-lg:pr-6 max-lg:flex max-lg:flex-col max-lg:justify-center">
                        <h3
                          className={`text-sm lg:text-base font-semibold ${expanded ? "max-lg:wrap-anywhere lg:truncate" : "truncate"} ${
                            finished
                              ? `text-muted line-through`
                              : "text-copy"
                          }`}
                        >
                          {habit.name}
                        </h3>
                        <p
                          className="text-xs font-semibold mt-0.5 lg:mt-2 flex flex-wrap items-center gap-1 text-muted"
                        >
                          <span className="relative group inline-flex">
                            <StreakIcon className="w-3.5 h-3.5 cursor-help" />
                            <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 group-hover:opacity-100 transition-opacity z-10">
                              Streak Counter
                            </span>
                          </span>
                          {goal ? `${goal.streak} ${goal.streak === 1 ? "week" : "weeks"}` : habit.streak}
                          {habit.category && habit.category !== "General" && <>
                            <span className={`ml-1 size-2 rounded-full shrink-0 ${categories[habit.category]}`} />
                            {habit.category}
                          </>}
                          {goal && <span className="lg:hidden text-brand">· {goal.days.length}/{goal.target} days</span>}
                        </p>
                        <button type="button" className="lg:hidden absolute inset-0 flex justify-end items-center text-muted"
                          aria-label={`Quest details: ${habit.name}`} aria-expanded={expanded}
                          aria-controls={`quest-details-${habit.id}`}
                          onClick={() => setExpandedId(expanded ? null : habit.id)}>
                          <svg className={expanded ? "rotate-180" : ""} aria-hidden="true" width="18" height="18"
                            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
                        </button>
                        </div>
                        <div id={`quest-details-${habit.id}`} className={`flex flex-wrap items-center gap-x-2 text-xs mt-1 text-muted
                          max-lg:order-3 max-lg:w-full max-lg:border-t max-lg:border-line ${expanded ? "" : "max-lg:hidden"}`}>
                          <span>{goal ? weeklyLabel(goal.target) : describe(habit.weekdays ?? everyDay)}</span>
                          {habit.reminder_time && (
                            <span className="inline-flex items-center gap-1 tabular-nums" title={`Reminder · ${progress.zone}`}>
                              <svg className="size-3.5" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" />
                              </svg>
                              <span className="sr-only">Reminder at </span>{habit.reminder_time.slice(0, 5)}
                            </span>
                          )}
                          <button type="button" aria-haspopup="dialog" aria-label={`Edit quest: ${habit.name}`}
                            className="font-bold text-brand hover:underline cursor-pointer py-1 max-lg:ml-auto max-lg:min-h-11"
                            onClick={() => setEditing(habit)}>Edit quest</button>
                          <button type="button" aria-haspopup="dialog" aria-label={`Delete quest: ${habit.name}`}
                            className="lg:hidden min-h-11 px-2 font-bold text-danger"
                            onClick={() => setDeleteId(habit.id)}>Delete</button>
                          {habit.description && <p className="lg:hidden w-full py-2 text-copy whitespace-pre-wrap wrap-anywhere">{habit.description}</p>}
                        </div>
                      </div>

                      <div className="flex gap-1 sm:gap-2 items-center ml-1 sm:ml-4 shrink-0">
                        {goal?.met ? (
                          <span className="text-xs font-bold rounded-sm px-3 py-2 text-brand bg-tint">Goal met ✓</span>
                        ) : !goal && !isDue(habit) ? (
                          <span className="text-xs font-semibold text-muted">Rest day</span>
                        ) : !habit.is_completed ? (
                          <button
                            type="button"
                            disabled={pendingClears.includes(habit.id)}
                            onClick={() => completeHabit(habit.id)}
                            className="px-3 lg:px-4 py-2 min-h-11 lg:min-h-0 text-xs font-bold text-white transition-all rounded-md lg:rounded-sm cursor-pointer active:scale-95 bg-action hover:bg-action-hover"
                          >
                            {pendingClears.includes(habit.id) ? "Saving..." : "Complete"}
                          </button>
                        ) : (
                          <span
                            className="px-2 sm:px-4 py-2 text-xs font-black border rounded-sm bg-tint border-highlight/50 text-brand"
                          >
                            {goal ? "Cleared today" : "Cleared!"}
                          </span>
                        )}

                        <button
                          type="button"
                          aria-label={`Delete quest: ${habit.name}`}
                          aria-haspopup="dialog"
                          onClick={() => setDeleteId(habit.id)}
                          className="hidden lg:block p-2 transition-colors rounded-sm cursor-pointer text-muted hover:text-danger hover:bg-danger/10"
                          title="Delete Quest"
                        >
                          ✕
                        </button>
                      </div>
                      {goal && <div className={`w-full max-lg:order-4 ${expanded ? "" : "max-lg:hidden"}`}>
                        <WeeklyProgress goal={goal} weekday={progress.weekday} />
                      </div>}
                      {habit.description && (
                        <details className="hidden lg:block w-full min-w-0 mt-2 text-sm">
                          <summary className="text-xs font-semibold cursor-pointer text-brand">Details</summary>
                          <p className="mt-2 p-3 bg-sunken rounded-md whitespace-pre-wrap wrap-anywhere">{habit.description}</p>
                        </details>
                      )}
                    </div>
                    </Fragment>
                  );
                })
              )}
            </div>
          </div>
          </div>
        </section>
        {editing && (
          <QuestEditor habit={editing} saveQuest={saveQuest} progress={progress}
            loadReminderStatus={loadReminderStatus} onClose={() => setEditing(null)} />
        )}
        {pendingDelete && (
          <DeleteQuestDialog habit={pendingDelete} deleteHabit={deleteHabit} archiveHabit={archiveHabit} onClose={() => setDeleteId(null)} />
        )}
        {hasExtras && (
          <aside id="adventure" aria-label="Adventure"
            className={`grid gap-3 lg:grid-cols-1 lg:gap-4 ${mobileAdventure ? "" : "max-lg:hidden"} ${collapsed ? "lg:hidden" : ""} ${missions && player.boss ? "grid-cols-2" : ""}`}>
            {player.boss && <WeeklyBoss key={player.boss.week} player={player} onClaim={claimBoss} />}
            {missions && <>
              <div className="hidden lg:block"><Missions progress={progress} /></div>
              <button className="game-card lg:hidden rounded-sm border border-line bg-panel p-3 text-left cursor-pointer"
                aria-haspopup="dialog" onClick={() => setMissionsOpen(true)}>
                <span className="block text-xs font-black uppercase tracking-wide text-muted">Weekly missions</span>
                <span className="block mt-1 text-sm font-bold text-brand">
                  {missions.filter(m => m.paid).length}/{missions.length} earned ↗
                </span>
              </button>
              {missionsOpen && (
                <QuestDialog title="Weekly missions" onClose={() => setMissionsOpen(false)}>
                  <Missions progress={progress} />
                </QuestDialog>
              )}
            </>}
            {progress?.monthly && <MonthlyChallenge key={progress.monthly.month}
              monthly={progress.monthly} today={progress.today} companion={player.profile?.companion}
              onClaim={claimMonthly} onEquip={saveCompanion} />}
            {partyProps && <PartyPanel key={player.id} {...partyProps} />}
          </aside>
        )}
      </div>
    </div>
  );
};

export default QuestSection;
