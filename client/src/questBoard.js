// A response sent before a permanent deletion can arrive after it.
// New quests get new database IDs, even when every field matches.
export function questBoard(state, action) {
  if (action.type === "delete") {
    return {
      deleted: new Set(state.deleted).add(action.id),
      habits: state.habits.filter(h => h.id !== action.id),
    };
  }
  const habits = typeof action === "function" ? action(state.habits) : action;
  return { ...state, habits: habits.filter(h => !state.deleted.has(h.id)) };
}
