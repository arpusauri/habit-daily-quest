import { useState } from "react";
import StreakIcon from "../assets/icons/check.svg?react";

const QuestSection = ({
  habits,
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
  const [statusFilter, setStatusFilter] = useState("all");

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
    if (
      searchQuery &&
      !habit.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    if (statusFilter === "active" && habit.is_completed) return false;
    if (statusFilter === "completed" && !habit.is_completed) return false;
    return true;
  });

  const activeCount = habits.filter((h) => !h.is_completed).length;

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-5 pb-12">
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
          className="flex border rounded-sm p-1 shrink-0 bg-sunken border-line"
        >
          {["all", "active", "completed"].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 text-xs font-bold rounded-sm capitalize transition-all cursor-pointer ${
                statusFilter === f ? "bg-action text-white" : "text-muted hover:text-copy"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Board Column */}
      <div className="border rounded-sm bg-board border-line">
        {/* Column Header */}
        <div
          className="flex items-center gap-2 px-4 py-3 border-b bg-sunken border-line"
        >
          <h2
            className="text-sm font-black uppercase tracking-wide text-copy"
          >
            Daily Quests
          </h2>
          <span
            className="text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center bg-action"
          >
            {activeCount}
          </span>
        </div>

        {/* Add Quest Row */}
        <form
          onSubmit={addHabit}
          className="flex gap-2 items-center p-3 border-b bg-panel border-line"
        >
          <input
            type="text"
            value={newHabitName}
            onChange={(e) => setNewHabitName(e.target.value)}
            placeholder="New daily quest..."
            className="flex-1 min-w-0 px-3 py-2 text-sm border rounded-sm focus:outline-none focus:ring-2 bg-panel text-copy placeholder-muted border-edge focus:ring-highlight focus:border-highlight"
          />
          <button
            type="submit"
            className="px-4 py-2 text-sm font-black text-white transition-all rounded-sm shrink-0 cursor-pointer bg-action hover:bg-action-hover active:scale-95"
          >
            Add Quest
          </button>
        </form>

        {/* Habits List */}
        <div className="p-4 space-y-3">
          {filteredHabits.length === 0 ? (
            <div
              className="p-6 text-center border border-dashed rounded-sm text-sm border-edge text-muted"
            >
              {habits.length === 0
                ? "No quests yet. Add one to get started!"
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
                  draggable
                  onDragStart={(e) => handleDragStart(e, habit)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, habit)}
                  onDragEnd={handleDragEnd}
                  className={`p-5 border-l-4 border rounded-sm flex justify-between items-center transition-all cursor-move ${itemClasses}`}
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
                  </div>

                  <div className="flex gap-2 items-center ml-4 shrink-0">
                    {!habit.is_completed ? (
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
