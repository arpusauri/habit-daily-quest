import { useState } from "react";
import StreakIcon from "../assets/icons/check.svg?react";

const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const everyDay = [1, 2, 3, 4, 5, 6, 7];
const describe = days => days.length === 7 ? "Every day" : days.map(day => labels[day - 1]).join(" · ");

function Weekdays({ days, onChange }) {
  return (
    <div role="group" aria-label="Repeat on" className="grid grid-cols-7 gap-1">
      {everyDay.map(day => {
        const selected = days.includes(day);
        return (
          <button key={day} type="button" aria-pressed={selected} disabled={selected && days.length === 1}
            onClick={() => onChange(selected ? days.filter(d => d !== day) : [...days, day].sort())}
            className="text-[11px] rounded-sm px-1 py-2 cursor-pointer font-bold text-muted bg-sunken aria-pressed:bg-action aria-pressed:text-white">
            {labels[day - 1]}
          </button>
        );
      })}
    </div>
  );
}

function Missions({ progress }) {
  return (
    <section className="mt-5 border border-line bg-panel rounded-sm p-4">
      <div className="flex flex-wrap justify-between items-center gap-1 mb-3">
        <h2 className="text-sm font-black uppercase tracking-wide">Weekly missions</h2>
        <span className="text-xs text-muted">Auto-awarded · Resets Monday ({progress.zone})</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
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

const QuestSection = ({
  habits,
  progress,
  showWeekly,
  saveSchedule,
  newHabitName,
  setNewHabitName,
  addHabit,
  completeHabit,
  deleteHabit,
  onReorderHabits,
}) => {
  const [draggedHabit, setDraggedHabit] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("today");
  const [days, setDays] = useState(everyDay);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const isDue = h => !progress || (h.weekdays ?? everyDay).includes(progress.weekday);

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

    if (!draggedHabit || draggedHabit.id === targetHabit.id) {
      setDraggedHabit(null);
      return;
    }

    const draggedIndex = habits.findIndex((h) => h.id === draggedHabit.id);
    const targetIndex = habits.findIndex((h) => h.id === targetHabit.id);

    const newHabits = [...habits];
    newHabits.splice(draggedIndex, 1);
    newHabits.splice(targetIndex, 0, draggedHabit);

    if (onReorderHabits) {
      onReorderHabits(newHabits);
    }

    setDraggedHabit(null);
  };

  const handleDragEnd = () => {
    setDraggedHabit(null);
    setDragOverIndex(null);
  };

  const filteredHabits = habits.filter((habit) => {
    if (statusFilter !== "all" && !isDue(habit)) return false;
    if (
      searchQuery &&
      !habit.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    if (statusFilter === "active" && habit.is_completed) return false;
    if (statusFilter === "completed" && !habit.is_completed) return false;
    return true;
  });

  const due = habits.filter(isDue);
  const activeCount = due.filter(h => !h.is_completed).length;

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-5 pb-12">
      {progress && showWeekly && <Missions progress={progress} />}
      {/* Top Bar: Search + Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-8 mb-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search quests..."
            className="w-full px-4 py-2 text-sm border rounded-sm focus:outline-none focus:ring-2 bg-panel text-copy placeholder-muted border-edge focus:ring-highlight focus:border-highlight"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-copy"
            >
              ✕
            </button>
          )}
        </div>

        <div
          className="flex flex-wrap border rounded-sm p-1 shrink-0 bg-sunken border-line"
        >
          {["today", "active", "completed", "all"].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`flex-1 whitespace-nowrap px-2 sm:px-3 py-1.5 text-xs font-bold rounded-sm capitalize transition-all cursor-pointer ${
                statusFilter === f ? "bg-action text-white" : "text-muted hover:text-copy"
              }`}
            >
              {f === "all" ? "All quests" : f}
            </button>
          ))}
        </div>
      </div>

      {/* Board Column */}
      <div className="border rounded-sm bg-board border-line">
        {/* Column Header */}
        <div
          className="flex flex-wrap items-center gap-2 px-4 py-3 border-b bg-sunken border-line"
        >
          <h2
            className="text-sm font-black uppercase tracking-wide text-copy"
          >
            {statusFilter === "all" ? "All" : progress ? labels[progress.weekday - 1] : "Daily"} Quests
          </h2>
          <span
            className="text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center bg-action"
          >
            {activeCount}
          </span>
          <span className="sm:ml-auto text-xs font-bold text-brand">
            {progress?.perfect.paid ? "✓ Perfect Day · 10 gems earned" :
              due.length ? `Perfect Day · ${due.length - activeCount}/${due.length} · +10 gems` : "Rest day"}
          </span>
        </div>

        {/* Add Quest Row */}
        <form
          onSubmit={event => {
            addHabit(event, days);
            if (!newHabitName.trim()) return;
            setStatusFilter(isDue({ weekdays: days }) ? "today" : "all");
            setSearchQuery("");
            setDays(everyDay);
          }}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center p-3 border-b bg-panel border-line"
        >
          <input
            type="text"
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
            Add Quest
          </button>
          <div className="col-span-full w-full max-w-md">
            <p className="text-xs font-semibold text-muted mb-1">Repeat · {describe(days)}</p>
            <Weekdays days={days} onChange={setDays} />
          </div>
        </form>

        {/* Habits List */}
        <div className="p-4 space-y-3">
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
              // Menentukan state background dan border item
              let itemClasses;
              if (draggedHabit?.id === habit.id) {
                itemClasses = `opacity-50 bg-sunken border-line`;
              } else if (dragOverIndex === index) {
                itemClasses = `bg-tint border-l-highlight border-line`;
              } else if (habit.is_completed) {
                itemClasses = `bg-board border-l-edge border-line`;
              } else {
                itemClasses = `bg-panel border-l-highlight border-line`;
              }

              return (
                <div
                  key={habit.id}
                  draggable={editing?.id !== habit.id}
                  onDragStart={(e) => handleDragStart(e, habit)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, habit)}
                  onDragEnd={handleDragEnd}
                  className={`p-3 sm:p-5 border-l-4 border rounded-sm flex flex-wrap justify-between items-center transition-all cursor-move ${itemClasses}`}
                >
                  <div className="text-left flex-1 min-w-0">
                    <h3
                      className={`text-base font-semibold truncate ${
                        habit.is_completed
                          ? `text-muted line-through`
                          : "text-copy"
                      }`}
                    >
                      {habit.name}
                    </h3>
                    <p
                      className="text-xs font-bold mt-2 flex items-center gap-1 text-muted"
                    >
                      <span className="relative group inline-flex">
                        <StreakIcon className="w-3.5 h-3.5 cursor-help" />
                        <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 group-hover:opacity-100 transition-opacity z-10">
                          Streak Counter
                        </span>
                      </span>
                      {habit.streak}
                    </p>
                    <button type="button" className="text-xs font-semibold text-brand underline underline-offset-2 cursor-pointer"
                      disabled={saving || String(habit.id).startsWith("temp_")}
                      aria-label={`Edit schedule for ${habit.name}`}
                      onClick={() => setEditing({ id: habit.id, days: habit.weekdays ?? everyDay })}>
                      {describe(habit.weekdays ?? everyDay)}
                    </button>
                  </div>

                  <div className="flex gap-2 items-center ml-4 shrink-0">
                    {!isDue(habit) ? (
                      <span className="text-xs font-semibold text-muted">Rest day</span>
                    ) : !habit.is_completed ? (
                      <button
                        type="button"
                        onClick={() => completeHabit(habit.id)}
                        className="px-4 py-2 text-xs font-black text-white transition-all rounded-sm cursor-pointer active:scale-95 bg-action hover:bg-action-hover"
                      >
                        Complete
                      </button>
                    ) : (
                      <span
                        className="px-4 py-2 text-xs font-black border rounded-sm bg-tint border-highlight/50 text-brand"
                      >
                        Cleared!
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => deleteHabit(habit.id)}
                      className="p-2 transition-colors rounded-sm cursor-pointer text-muted hover:text-danger hover:bg-danger/10"
                      title="Delete Quest"
                    >
                      ✕
                    </button>
                  </div>
                  {editing?.id === habit.id && (
                    <div className="w-full mt-4 border-t border-line pt-3">
                      <Weekdays days={editing.days} onChange={next => setEditing({ ...editing, days: next })} />
                      <div className="flex justify-end gap-4 mt-3 text-xs font-bold">
                        <button disabled={saving} onClick={() => setEditing(null)}>Cancel</button>
                        <button disabled={saving} className="bg-action text-white rounded-sm px-3 py-2"
                          onClick={async () => {
                            setSaving(true);
                            if (await saveSchedule(habit.id, editing.days)) setEditing(null);
                            setSaving(false);
                          }}>Save schedule</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default QuestSection;
