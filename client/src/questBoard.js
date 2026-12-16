// Serialize board reads and writes through response parsing. A failed save
// must not prevent later actions, and sign-out cancels queued work.
export function createQuestQueue(accountId) {
  let tail = Promise.resolve();
  let controller = new AbortController();
  return {
    accountId,
    run(task) {
      const { signal } = controller;
      const result = tail.then(async () => {
        signal.throwIfAborted();
        const value = await task(signal);
        signal.throwIfAborted();
        return value;
      });
      tail = result.catch(() => {});
      return result;
    },
    cancel() {
      controller.abort();
      controller = new AbortController();
      tail = Promise.resolve();
    },
  };
}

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
