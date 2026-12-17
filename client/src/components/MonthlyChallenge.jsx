import MonthlyLandscape from "./MonthlyLandscape";
import { useState } from "react";
import QuestDialog from "./QuestDialog";
import CompanionSprite from "./CompanionSprite";
import { monthCalendar } from "./monthly";

function Calendar({ calendar, activeDays }) {
  return (
    <section aria-label="Monthly activity">
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-sm font-black">Active days</h3>
        <span className="text-xs text-muted">Resets {calendar.resetLabel}</span>
      </div>
      <div className="grid grid-cols-7 text-center gap-1 text-xs font-bold">
        {["M","T","W","T","F","S","S"].map((label,i) => <span key={i} className="text-muted">{label}</span>)}
        {Array.from({ length: calendar.days }, (_,i) => {
          const day = i+1;
          const active = activeDays.includes(day);
          return (
            <span key={day} style={i === 0 ? {gridColumnStart: calendar.offset + 1} : undefined}
              aria-current={day === calendar.today ? "date" : undefined}
              className={`rounded py-1 aria-[current=date]:ring-2 aria-[current=date]:ring-inset aria-[current=date]:ring-brand ${
                active ? "bg-action text-white" : day > calendar.today ? "bg-sunken text-muted opacity-60" : "bg-sunken text-muted"
              }`}>
              {day}<span className="sr-only">{active ? " active" : day > calendar.today ? " upcoming" : " inactive"}</span>
            </span>
          );
        })}
      </div>
    </section>
  );
}

export default function MonthlyChallenge({ monthly, today, companion, onClaim, onEquip }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { reward, goal, activeDays, claimed, month } = monthly;
  const calendar = monthCalendar(monthly, today);
  const count = activeDays.length;
  const remaining = Math.max(0, goal - count);
  const equipped = companion?.skin === reward.id;
  const owned = monthly.skins.some(s => s.id === reward.id);
  const time = calendar.daysLeft === 0 ? "Last day" : calendar.daysLeft === 1 ? "1 day left" : calendar.daysLeft + " days left";
  const status = claimed ? "Claimed" : !remaining ? "Claim reward" : time;
  const bar = (
    <span className="flex gap-0.5 mt-2" aria-hidden="true">
      {Array.from({length: goal}, (_,i) => (
        <span key={i} className={`flex-1 h-2 rounded-xs ${i < count ? "bg-highlight" : "bg-edge/50"}`} />
      ))}
    </span>
  );

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!claimed) await onClaim(month);
      else await onEquip({ species: reward.species, skin: reward.id,
        name: companion?.species === reward.species ? companion.name : "" });
    } catch (err) {
      setError(err.message || "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => { setOpen(true); setError(""); }}
      className="quest-surface col-span-full text-left p-3 rounded-sm cursor-pointer">
      <span className="flex items-center gap-3">
        <span className="size-12 shrink-0"><CompanionSprite species={reward.species} skin={reward.id} stage={1} /></span>
        <span className="flex-1 min-w-0">
          <span className="flex flex-wrap justify-between gap-x-2 font-bold text-brand text-[11px]">
            <span className="uppercase tracking-wide">Monthly challenge</span>
            <span>{status} ↗</span>
          </span>
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <strong className="text-sm">{reward.name}</strong>
            <span className="text-xs tabular-nums">{Math.min(count,goal)}/{goal} days</span>
          </span>
          {bar}
        </span>
      </span>
    </button>
    {open && <QuestDialog title="Monthly challenge" busy={busy} onClose={() => setOpen(false)}>
      <header className="relative bg-[#123d43] text-white">
        <MonthlyLandscape />
        <div className="relative w-3/5 px-4 pt-5 pb-8">
          <p className="text-[11px] uppercase font-bold tracking-widest text-[#c7f3cc]">{calendar.title}</p>
          <h2 className="font-black text-xl sm:text-2xl mt-1">Consistency</h2>
          <p className="text-xs sm:text-sm mt-1">Complete a quest on {goal} different days this month.</p>
        </div>
        <span className="absolute bottom-[5%] right-[7%] w-[31%] max-w-28">
          <CompanionSprite species={reward.species} skin={reward.id} stage={1} />
        </span>
      </header>
      <div className="space-y-4 p-4 sm:p-5">
        <div>
          <div className="flex justify-between items-center gap-2">
            <h3 className="text-sm font-bold"><b className="text-xl">{Math.min(count,goal)}</b> / {goal} active days</h3>
            <span className="text-[11px] rounded-full px-2 py-1 font-bold bg-tint text-brand">{time}</span>
          </div>
          {bar}
          <p className="text-xs text-muted mt-2">
            {!remaining ? "Challenge complete!" : remaining > calendar.daysLeft + Number(!activeDays.includes(calendar.today))
              ? "Too few days left to finish. A new challenge starts " + calendar.resetLabel + "."
              : remaining + (remaining === 1 ? " more active day" : " more active days") + " to go. Each day counts once."}
          </p>
        </div>
        <section className="flex gap-3 items-center rounded-lg bg-tint p-2">
          <span className="size-12 shrink-0"><CompanionSprite species={reward.species} skin={reward.id} stage={2} /></span>
          <div>
            <p className="text-xs text-muted">{owned ? "In your collection" : "Exclusive companion skin"}</p>
            <h3 className="font-black text-sm">{reward.name}</h3>
          </div>
        </section>
        <Calendar calendar={calendar} activeDays={activeDays} />
        <div aria-live="polite">
          {error && <p role="alert" className="text-danger text-sm mb-2">{error}</p>}
          {claimed && !equipped && <p className="text-xs mb-2 text-muted">Claimed permanently. Equipping this skin makes {reward.name} your public companion.</p>}
          <button type="button" disabled={busy || remaining > 0 || (claimed && equipped)}
            className="w-full min-h-11 rounded-md bg-action text-white text-sm font-bold cursor-pointer disabled:cursor-default disabled:bg-sunken disabled:text-muted"
            onClick={submit}>
            {busy ? "Saving…" : claimed ? equipped ? "Claimed and equipped ✓" : "Equip " + reward.name :
              remaining ? "Unlock at " + goal + " active days" : owned ? "Mark challenge complete" : "Claim " + reward.name}
          </button>
        </div>
      </div>
    </QuestDialog>}
  </>;
}
