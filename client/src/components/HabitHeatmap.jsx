import { useEffect, useMemo, useState } from "react";
import { ActivityCalendar } from "react-activity-calendar";
import { indexActivity, label, monthlyRecap, period, rate, reportFor, weekday } from "./activity";
import { categories } from "./categories";
import ProgressCard from "./ProgressCard";
import MonthlyRecap from "./MonthlyRecap";

const defaultColors = ["#f0fdf4", "#bbf7d0", "#4ade80", "#22c55e", "#166534"];

const heatmaps = {
  sr_dark: ["#343044", "#594388", "#8462c1", "#ad8dfa", "#e1d5ff"],
  ssr_matrix: ["#0e321b", "#126239", "#16a550", "#28df71", "#92ffae"],
  shop_aurora: ["#363960", "#6d48aa", "#b66ad9", "#f09fff", "#8ff5ff"],
  ssr_starforge: ["#30394e", "#835032", "#c97927", "#ffb940", "#ffe7a0"],
  ssr_notepad: ["#f7eed6", "#ffcdba", "#fa937f", "#db514d", "#9c2833"],
};

const panel = "game-card bg-panel rounded-md border border-line min-w-0 p-3 sm:p-5";
const choice = "text-xs font-bold text-muted hover:text-copy aria-pressed:bg-action aria-pressed:text-white px-3 py-2 rounded-sm cursor-pointer";
const nav = "size-9 rounded-sm border border-line bg-panel hover:bg-tint disabled:opacity-40 disabled:cursor-default cursor-pointer";
const shortDate = { month: "short", day: "numeric" };
const fullDate = { ...shortDate, year: "numeric" };

function Year({ index, colors }) {
  return (
    <section className={panel}>
      <h3 className="font-black">Last 365 days</h3>
      <div className="my-3 text-xs text-muted flex flex-wrap gap-x-5 gap-y-1">
        <span>{index.active} active days</span>
        <span>Best run · {index.longest} consecutive days</span>
        <span>Most cleared in a day · {index.peak}</span>
      </div>
      <div className="overflow-x-auto">
        <ActivityCalendar data={index.year} theme={{ dark: colors, light: colors }}
          blockSize={12} blockMargin={4} blockRadius={2} fontSize={12} showWeekdayLabels
          labels={{ legend: { less: "Less", more: "More" }, totalCount: "{{count}} quests cleared" }} />
      </div>
    </section>
  );
}

function Summary({ report, previous, unit }) {
  const active = report.days.filter(day => day.count > 0).length;
  const elapsed = report.days.filter(day => !day.future).length;
  const baseline = previous.days.slice(0,elapsed).reduce((sum,day) => sum + day.count,0);
  const delta = report.total - baseline;
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      {[[report.total,"Cleared", (delta > 0 ? "+" : "") + delta + " vs last " + unit],
        [rate(report.done,report.due),"Tracked rate",report.due ? report.done + " of " + report.due : "No data"],
        [active,"Active days",elapsed + " days elapsed"]].map(([value,title,detail]) =>
        <div key={title} className="game-card bg-panel border border-line rounded-md p-2 sm:p-4">
          <p className="font-black text-2xl sm:text-3xl text-brand tabular-nums">{value}</p>
          <p className="text-xs font-bold">{title}</p>
          <p className="text-[11px] text-muted mt-1">{detail}</p>
        </div>)}
    </div>
  );
}

function Bars({ days, onSelect }) {
  const max = Math.max(1,...days.map(d => d.count));
  return <section className={panel}>
    <h3 className="font-black">Daily completions</h3>
    <div className="flex gap-1 sm:gap-2 mt-4 items-end overflow-x-auto">
      {days.map(({day,count,future}) => (
        <button key={day} disabled={future} onClick={() => onSelect(day)}
          className="flex-1 min-w-6 flex flex-col items-center gap-1 text-xs cursor-pointer hover:bg-tint focus-visible:outline-brand disabled:opacity-40 disabled:cursor-default"
          aria-label={label(day,fullDate) + ", " + count + " cleared"}>
          <span className="h-32 flex flex-col justify-end w-full items-center gap-1">
            <strong className="tabular-nums">{future ? "" : count}</strong>
            <span className={`w-3/4 max-w-14 rounded-t-sm ${count ? "bg-action" : "bg-edge"}`}
              style={{ height: Math.max(3, 100 * count / max) }} />
          </span>
          <span className="text-muted">{days.length === 7 ? label(day,{weekday:"short"}) : Number(day.slice(-2))}</span>
        </button>
      ))}
    </div>
    <p className="text-xs text-muted mt-4">Select a day to see its quests.</p>
  </section>;
}

function Calendar({ index, days, selected, onSelect, colors }) {
  const current = days.find(d => d.day === selected) ?? days.findLast(d => !d.future);
  const unknown = current.count - current.entries.filter(e => e.status === "Cleared").length;
  const tracked = index.earliest && current.day >= index.earliest;
  return <div className="grid lg:grid-cols-[3fr_2fr] gap-4 items-start">
    <section className={panel}>
      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
        {["Mo","Tu","We","Th","Fr","Sa","Su"].map(name =>
          <span className="text-xs text-muted font-bold" key={name}>{name}</span>)}
        {days.map(({day,count,future},i) => (
          <button key={day} aria-pressed={current.day === day} disabled={future}
            aria-label={label(day,fullDate) + ", " + count + " cleared"} onClick={() => onSelect(day)}
            style={{ gridColumnStart: i ? undefined : weekday(day) }}
            className="rounded-sm flex flex-col gap-1 py-2 items-center text-xs font-bold border border-transparent bg-board cursor-pointer hover:border-highlight aria-pressed:bg-tint aria-pressed:border-brand disabled:cursor-default disabled:opacity-40">
            <span className={day === index.today ? "text-brand underline underline-offset-2" : ""}>{Number(day.slice(-2))}</span>
            <span className="h-5 min-w-5 grid place-items-center px-0.5 rounded text-[10px] tabular-nums"
              style={{background: future ? "transparent" : colors[count >= 10 ? 4 : count >= 5 ? 3 : count >= 3 ? 2 : count ? 1 : 0],
                color: count >= 5 ? colors[0] : colors[4]}}>{count || ""}</span>
          </button>
        ))}
      </div>
    </section>
    <section className={panel}>
      <h3 className="font-black">{label(current.day,{...fullDate,weekday:"short"})}</h3>
      <p className="text-xs text-muted mb-3">{current.count} cleared</p>
      <ul className="divide-y divide-line">
        {current.entries.map(({habit,status}) =>
          <li key={habit.id} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span className="wrap-anywhere">{habit.name}</span>
            <span className={`text-xs font-bold ${status === "Cleared" ? "text-brand" : status === "Missed" ? "text-danger" : "text-muted"}`}>{status}</span>
          </li>)}
      </ul>
      {unknown > 0 && <p className="text-muted text-xs">{unknown} {unknown === 1 ? "clear" : "clears"} without individual records.</p>}
      {!tracked ? <p className="text-xs text-muted">Schedule history unavailable for this day.</p> :
        !current.entries.length && <p className="text-xs text-muted">No tracked quests scheduled.</p>}
    </section>
  </div>;
}

function WeeklyHistory({ goal, archived }) {
  return <div className="mt-3">
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span>Weeks met <b className="text-brand">{goal.successes}/{goal.attempts} · {rate(goal.successes, goal.attempts)}</b></span>
      <span>{archived ? "Paused" : "Current"} streak <b>{goal.streak} wk</b></span>
      <span>Best <b>{goal.best} wk</b></span>
    </div>
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-brand font-bold">Weekly history · All time</summary>
      <ul className="mt-1 max-h-56 overflow-auto divide-y divide-line">
        {goal.history.slice().reverse().map(row =>
          <li key={row.week} className="py-2 flex justify-between flex-wrap gap-2">
            <span>Week of {label(row.week, fullDate)}</span>
            <span className={row.status === "Met" ? "text-brand font-bold" : "text-muted"}>
              {row.count}/{row.target} · {row.status}
            </span>
          </li>)}
      </ul>
      <p className="text-muted">Unfinished partial weeks and paused weeks do not break a streak or count against your rate.</p>
    </details>
  </div>;
}

function Statistics({ rows, archiveHabit }) {
  const [filter,setFilter] = useState("All");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const visible = rows.filter(({habit}) => filter === "All" || habit.category === filter);
  async function toggle(habit) {
    setBusy(true);
    setError("");
    try { await archiveHabit(habit.id,!habit.archived); }
    catch (error) { setError(error.message || "Could not update this quest. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className={panel}>
    <header className="flex flex-wrap gap-2 justify-between items-center">
      <h3 className="font-black">Habit breakdown</h3>
      <select className="text-sm text-copy bg-panel border border-edge rounded-sm p-2" aria-label="Filter category"
        value={filter} onChange={event => setFilter(event.target.value)}>
        {["All",...Object.keys(categories)].map(c => <option key={c} value={c}>{c === "All" ? "All categories" : c}</option>)}
      </select>
    </header>
    <p className="text-xs text-muted mt-2">Fixed schedules use the selected period. Weekly goals show all-time results. Archiving pauses the streak and keeps history.</p>
    {error && <p role="alert" className="text-danger text-sm mt-2">{error}</p>}
    {!visible.length && <p className="text-sm text-muted py-4">No matching habits.</p>}
    {[false,true].map(archived => {
      const group = visible.filter(row => row.habit.archived === archived);
      return group.length > 0 && <div key={String(archived)}>
        <h4 className="my-3 text-xs text-muted font-black uppercase tracking-wide">{archived ? "Archived" : "Active"} · {group.length}</h4>
        <ul className="divide-y divide-line">
          {group.map(({habit,done,due}) =>
            <li key={habit.id} className="py-3">
              <div className="flex gap-3 justify-between items-center">
                <div className="min-w-0">
                  <p className="text-xs text-muted flex gap-2 items-center"><span className={`rounded-full size-2 ${categories[habit.category]}`} />{habit.category}</p>
                  <h4 className="font-bold wrap-anywhere">{habit.name}</h4>
                </div>
                <button className="text-xs px-3 py-2 font-bold text-brand border border-line rounded-sm hover:bg-tint cursor-pointer"
                  disabled={busy} onClick={() => toggle(habit)}>{archived ? "Restore" : "Archive"}</button>
              </div>
              {habit.weekly ? <WeeklyHistory goal={habit.weekly} archived={archived} /> : <>
              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 rounded-full h-2 bg-sunken overflow-hidden">
                  <div className="h-full bg-action" style={{ width: due ? rate(done,due) : 0 }} />
                </div>
                <span className="text-xs font-bold tabular-nums">{due ? done + "/" + due + " · " + rate(done,due) : "No tracked days"}</span>
              </div>
              <p className="text-xs text-muted">{archived ? "Paused" : "Current"} streak {habit.streak} · Best {habit.best} · Last cleared {habit.clears.length ? label(habit.clears.at(-1),fullDate) : "—"}</p>
              </>}
            </li>)}
        </ul>
      </div>;
    })}
  </section>;
}

export default function HabitHeatmap({ apiUrl, authFetch, archiveHabit, refreshTrigger, equippedTheme }) {
  const [index, setIndex] = useState(null);
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);
  const [tab,setTab] = useState("Overview");
  const [unit,setUnit] = useState("week");
  const [selected,setSelected] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authFetch(apiUrl + "/api/activity",{signal:controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) { setIndex(indexActivity(data)); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
    }
    load();
    return () => controller.abort();
  },[apiUrl,authFetch,refreshTrigger,retry]);

  const day = selected ?? index?.today;
  const recap = tab === "Recap";
  const mode = tab === "Calendar" || recap ? "month" : unit;
  const range = useMemo(() => day && period(day,mode),[day,mode]);
  const report = useMemo(() => index && !recap && reportFor(index,range),[index,range,recap]);
  const previous = useMemo(() => index && !recap && reportFor(index,period(day,mode,-1)),[index,day,mode,recap]);
  if (error) return <div role="alert" className="p-5 text-center">Could not load activity. <button className="text-brand underline" onClick={()=>setRetry(n=>n+1)}>Retry</button></div>;
  if (!index) return <p className="p-5 text-center text-muted">Loading activity…</p>;
  const title = mode === "month" ? label(day,{month:"long",year:"numeric"}) :
    label(range.start,shortDate) + " – " + label(range.end,fullDate);
  const colors = heatmaps[equippedTheme] ?? defaultColors;
  const selectDay = date => { setSelected(date); setTab("Calendar"); };
  return (
    <div className="mx-auto w-full max-w-5xl p-3 sm:p-5 space-y-4 text-copy">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-black">Activity</h2>
        {!recap && <ProgressCard report={report} title={title} start={range.start} />}
      </div>
      <div className="flex flex-wrap gap-2 justify-between">
        <div className="flex w-full sm:w-auto bg-sunken rounded p-1">
          {["Overview","Calendar","Statistics","Recap"].map(name =>
            <button key={name} className={choice + " flex-1 max-sm:px-1"} aria-pressed={tab === name} onClick={()=>setTab(name)}>{name}</button>)}
        </div>
        {!recap && tab !== "Calendar" && <div className="flex bg-sunken rounded p-1">
          {["week","month"].map(value => <button className={choice} key={value} aria-pressed={unit === value}
            onClick={()=>setUnit(value)}>{value === "week" ? "Weekly" : "Monthly"}</button>)}
        </div>}
      </div>
      <div className="flex gap-2 items-center justify-between">
        <button className={nav} aria-label={"Previous " + mode} onClick={()=>setSelected(period(day,mode,-1).start)}>‹</button>
        <button className="text-sm font-bold cursor-pointer" onClick={()=>setSelected(null)} title="Go to today">
          {title}{range.end < index.today && <span className="block text-xs text-brand">Back to today</span>}
        </button>
        <button className={nav} aria-label={"Next " + mode} disabled={range.end >= index.today}
          onClick={()=>setSelected(period(day,mode,1).start)}>›</button>
      </div>
      {recap ? (index.challenge && index.victories ?
        <MonthlyRecap recap={monthlyRecap(index, day)} /> :
        <p role="alert" className="text-sm text-muted">Monthly recaps require the updated Activity API.</p>
      ) : <>
      <Summary report={report} previous={previous} unit={mode} />
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">{index.earliest ? "Tracking since " + label(index.earliest,fullDate) : "No schedule history yet"} · {index.zone}</summary>
        <p className="mt-2 leading-relaxed">The rate covers fixed schedules through today. Cleared totals include weekly goals and older records. Weekly success rates are in Statistics.</p>
      </details>
      {tab === "Overview" && <>
        <Bars days={report.days} onSelect={selectDay} />
        <Year index={index} colors={colors} />
      </>}
      {tab === "Calendar" && <Calendar index={index} days={report.days} selected={day} onSelect={selectDay} colors={colors} />}
      {tab === "Statistics" && <Statistics rows={report.rows} archiveHabit={archiveHabit} />}
      </>}
    </div>
  );
}
