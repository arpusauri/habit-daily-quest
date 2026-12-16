import { useEffect, useState } from "react";
import QuestDialog from "./QuestDialog";
import { categories } from "./categories";
import { label } from "./activity";
import { nextReminder } from "./reminder";

const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const everyDay = [1, 2, 3, 4, 5, 6, 7];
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

function TargetPicker({ value, onChange, editing = false }) {
  return <fieldset className="min-w-0 mt-2">
    <legend className="text-xs font-bold mb-2">Days per week</legend>
    <div className="grid grid-cols-7 gap-1">
      {everyDay.map(n => <button key={n} type="button" aria-pressed={n === value}
        onClick={() => onChange(n)}
        className="rounded-sm py-2 text-xs font-bold cursor-pointer bg-sunken text-muted aria-pressed:bg-action aria-pressed:text-white">
        {n}
      </button>)}
    </div>
    <p className="text-xs text-muted mt-2">
      {editing ? "Target changes start next Monday." : "Choose any days, Monday through Sunday. One clear per day."}
    </p>
  </fieldset>;
}

function CategoryPicker({ value, onChange }) {
  return (
    <label className="flex items-center gap-2 mt-2 text-xs font-bold text-muted">
      Category
      <select className="min-w-0 border border-edge rounded-sm p-2 bg-panel text-copy"
        value={value} onChange={event => onChange(event.target.value)}>
        {Object.keys(categories).map(label => <option key={label}>{label}</option>)}
      </select>
    </label>
  );
}

const field = "w-full mt-1.5 rounded-md border border-edge bg-panel px-3 py-2 text-sm font-normal text-copy placeholder-muted focus:outline-none focus:ring-2 focus:ring-highlight";

function ReminderPreview({ time, days, progress, habit, loadReminderStatus }) {
  const [now, setNow] = useState(() => new Date());
  const [device, setDevice] = useState(undefined);
  useEffect(() => {
    const request = new AbortController();
    const refresh = () => {
      setNow(new Date());
      loadReminderStatus(request.signal).then(value => {
        if (!request.signal.aborted) setDevice(value);
      }).catch(() => {
        if (!request.signal.aborted) setDevice({ error: true });
      });
    };
    refresh();
    const timer = setInterval(() => setNow(new Date()), 15000);
    window.addEventListener("focus", refresh);
    return () => {
      request.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [loadReminderStatus]);

  const next = nextReminder({ now, zone: progress.zone, time, days, habit, gameDay: progress.today, device });
  const enabled = device?.publicKey && device.preferences && device.preferences.custom !== false;
  const when = next && (next.offset === 0 ? "Today" : next.offset === 1 ? "Tomorrow"
    : label(next.date, { weekday: "short", day: "numeric", month: "short" }));
  return <div aria-live="polite" className="mt-2 space-y-1 text-xs text-muted">
    {next && <p>{enabled ? "Next reminder" : "Scheduled"} · <b className="text-copy">{when} at {time}</b> ({progress.zone})</p>}
    {device === undefined ? <p>Checking this device…</p>
      : device?.error ? <p>Could not check push settings.</p>
      : !enabled && <p>Enable push and custom quest reminders in Settings → Notifications on this device.</p>}
  </div>;
}

export function QuestOptions({ draft, onChange, habit, progress, loadReminderStatus }) {
  const { category = "General", description = "", days = everyDay, repeat = "Every day", target = 3 } = draft;
  const change = values => onChange({ ...draft, ...values });
  const modes = habit ? ["Every day", "Specific days"] : ["Every day", "Specific days", "Weekly target"];
  return (
    <div className="mt-3 space-y-4">
      <label className="block text-xs font-bold">
        <span className="flex items-center justify-between gap-2">
          <span>Private description <span className="text-muted font-normal">(optional)</span></span>
          <span className="text-muted tabular-nums">{description.length}/500</span>
        </span>
        <textarea rows={3} maxLength={500} value={description}
          onChange={event => change({ description: event.target.value })}
          className={`${field} resize-y block`} placeholder="Add a goal or a few steps to follow..." />
      </label>
      <CategoryPicker value={category} onChange={category => change({ category })} />
      {habit?.weekly ? (
        <p className="text-xs font-semibold">Weekly target · {habit.weekly.days.length}/{habit.weekly.target} days this week</p>
      ) : (
        <fieldset className="min-w-0">
          <legend className="text-xs font-bold mb-2">Repeat</legend>
          <div className="grid grid-flow-col auto-cols-fr gap-1">
            {modes.map(mode => (
              <button key={mode} type="button" aria-pressed={repeat === mode} onClick={() => change({ repeat: mode })}
                className="rounded-sm px-1 py-2 text-xs font-bold bg-sunken text-muted cursor-pointer aria-pressed:bg-action aria-pressed:text-white">
                {mode}
              </button>
            ))}
          </div>
          {repeat === "Specific days" && <div className="mt-2"><Weekdays days={days} onChange={days => change({ days })} /></div>}
        </fieldset>
      )}
      {repeat === "Weekly target" && <TargetPicker editing={!!habit} value={target} onChange={target => change({ target })} />}
      <div className="border-t border-line pt-3">
        <label className="flex justify-between gap-3 items-center text-sm font-bold cursor-pointer">
          Quest reminder
          <input type="checkbox" role="switch" checked={draft.reminderTime != null}
            className="appearance-none w-10 h-6 rounded-full bg-muted checked:bg-action cursor-pointer before:block before:m-1 before:bg-white before:size-4 before:rounded-full before:transition-transform checked:before:translate-x-4"
            onChange={event => change({ reminderTime: event.target.checked ? "09:00" : null })} />
        </label>
        {draft.reminderTime != null && <>
          <input type="time" aria-label="Reminder time" required step={60} className={field}
            value={draft.reminderTime} onChange={event => change({ reminderTime: event.target.value })} />
          <ReminderPreview time={draft.reminderTime} days={repeat === "Specific days" ? days : everyDay}
            progress={progress} habit={habit} loadReminderStatus={loadReminderStatus} />
        </>}
      </div>
    </div>
  );
}

export default function QuestEditor({ habit, saveQuest, onClose, progress, loadReminderStatus }) {
  const [draft, setDraft] = useState(() => ({
    name: habit.name,
    description: habit.description ?? "",
    reminderTime: habit.reminder_time?.slice(0, 5) ?? null,
    category: habit.category,
    days: habit.weekdays,
    repeat: habit.weekly ? "Weekly target" : habit.weekdays.length === 7 ? "Every day" : "Specific days",
    target: habit.weekly?.nextTarget ?? habit.weekly?.target,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!draft.name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await saveQuest(habit.id, {
        name: draft.name.trim(),
        description: draft.description.trim(),
        reminderTime: draft.reminderTime,
        category: draft.category,
        weekdays: draft.repeat === "Specific days" ? draft.days : everyDay,
        weeklyTarget: draft.target,
        revision: habit.edit_revision,
      });
      onClose();
    } catch (err) {
      setError(err.message || "Could not save your changes.");
      setBusy(false);
    }
  }

  return (
    <QuestDialog title="Edit quest" onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="quest-surface rounded-lg p-5 sm:p-6">
        <h2 className="text-lg font-black mb-4 pr-10">Edit quest</h2>
        <fieldset disabled={busy} className="min-w-0">
          <label className="block text-xs font-bold">
            Quest name
            <input required maxLength={255} className={field} value={draft.name}
              onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <QuestOptions draft={draft} onChange={setDraft} habit={habit} progress={progress}
            loadReminderStatus={loadReminderStatus} />
          {error && <p role="alert" className="text-sm text-danger mt-4">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-line pt-4 mt-5 text-sm font-bold">
            <button type="button" className="rounded-md border border-edge px-4 py-2 hover:bg-sunken cursor-pointer" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={!draft.name.trim() || busy}
              className="bg-action hover:bg-action-hover text-white rounded-md px-4 py-2 cursor-pointer disabled:opacity-50">
              {busy ? "Saving..." : "Save changes"}
            </button>
          </div>
        </fieldset>
      </form>
    </QuestDialog>
  );
}

