import { useState } from "react";
import QuestDialog from "./QuestDialog";
import { growth, stages } from "./companionGrowth";

const pets = {
  sprig: { label: "Sprig", kind: "Leaf sprite", coat: "#83cf63", shade: "#358951", light: "#edffa1" },
  ember: { label: "Ember", kind: "Fire fox", coat: "#ff984a", shade: "#c74538", light: "#ffe494" },
  ripple: { label: "Ripple", kind: "Tide drake", coat: "#58cbe9", shade: "#4966bf", light: "#c0fff6" },
};

function Sprite({ species, stage }) {
  const { coat, shade, light } = pets[species];
  return (
    <svg viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true" className="size-full">
      <path fill="#16182f" opacity=".16" d="M5 21h14v2H5z" />
      {stage === 2 && <path fill="#ffc438" d="M1 8h1V6h1v2h1v1H3v2H2V9H1zM19 3h2V1h1v2h2v1h-2v2h-1V4h-2z" />}
      <g transform={stage === 0 ? "translate(3 5) scale(.75)" : undefined}>
        {species === "sprig" && <>
          <path fill={shade} d="M11 10V6H8V5H6V2h4v1h2v2h1V3h2V2h4v3h-2v1h-3v2h-1v2z" />
          <path fill={coat} d="M6 2h4v1h1v1H8V3H6zM15 2h4v1h-2v1h-3V3h1z" />
        </>}
        {[false, true].map(right => (
          <g key={String(right)} transform={right ? "translate(24 0) scale(-1 1)" : undefined}>
            {stage === 2 && <>
              <path fill={shade} d="M0 11h2v1h3v2h3v6H4v-1H2v-2H1v-3H0z"/>
              <path fill={light} d="M1 12h1v1h2v1h2v2H4v-1H2v-1H1z"/>
            </>}
            {species === "ember" && <>
              <path fill={shade} d="M4 3h2v1h2v2h2v4H4z" />
              <path fill={light} d="M5 5h1v1h1v1h1v2H5z" />
            </>}
            {species === "ripple" && <>
              <path fill={shade} d="M2 7h2v1h2v1h2v5H3v-2H1v-1h2V9H2z" />
              <path fill={light} d="M6 8V4h2v2h2v2z" />
            </>}
            <path fill={shade} d="M7 13h5v8H9v1H6v-3H5v-4h2z" />
            <path fill={coat} d="M8 16h4v4H8v-1H7v-2h1z" />
            <path fill={shade} d="M4 10h1V8h2V7h10v1h2v2h1v5h-2v2H6v-2H4z" />
          </g>
        ))}
        <path fill={coat} d="M5 10h1V9h2V7h8v2h2v1h1v4h-2v2H7v-2H5z"/>
        <path fill={light} d="M7 13h3v-1h4v1h3v2h-2v1H9v-1H7zM9 18h6v2H9z"/>
        <path fill="#20203a" d="M7 11h2v3H7zM15 11h2v3h-2zM11 13h2v1h-2z"/>
        <path fill="white" d="M7 11h1v1H7zM15 11h1v1h-1z"/>
        {stage > 0 && <path fill={stage === 2 ? "#ffca37" : "#a23165"} d="M6 16h12v2H9v2H7v1H4v-2h2z"/>}
        {stage === 2 && <path fill="#ffdf56" d="M9 4h1v1h1V3h2v2h1V4h1v4H9z"/>}
      </g>
    </svg>
  );
}

function Picker({ current, total, onSave, close }) {
  const [species, setSpecies] = useState(current?.species ?? "sprig");
  const [name, setName] = useState(current?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { index } = growth(total);
  async function save(selection) {
    if (busy) return;
    setBusy(true);
    try {
      await onSave(selection);
      close();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <QuestDialog title="Companion" busy={busy} onClose={close}>
      <form className="p-4 sm:p-5 text-sm space-y-4" onSubmit={e => {
        e.preventDefault();
        save({ species, name: name.trim() });
      }}>
        <h2 className="pr-10 font-black text-lg">Choose a companion</h2>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(pets).map(([id, pet]) => (
            <button key={id} type="button" disabled={busy} aria-pressed={species === id} onClick={() => setSpecies(id)}
              className="rounded-lg border border-edge bg-sunken p-1 pb-2 cursor-pointer aria-pressed:ring-2 aria-pressed:ring-brand aria-pressed:bg-tint">
              <span className="block mx-auto max-w-16"><Sprite species={id} stage={index} /></span>
              <strong>{pet.label}</strong>
              <span className="block text-[11px] text-muted">{pet.kind}</span>
            </button>
          ))}
        </div>
        <label className="block text-xs font-bold">Public nickname (optional)
          <input value={name} disabled={busy} placeholder={pets[species].label}
            onChange={e => setName(Array.from(e.target.value).slice(0, 20).join(""))}
            className="block w-full mt-1 p-2 bg-panel border border-edge rounded text-base font-normal" />
        </label>
        <div>
          <h3 className="font-bold text-brand">{total} lifetime quest clears</h3>
          <ol className="grid grid-cols-3 mt-2 text-center text-xs">
            {stages.map((stage, i) => (
              <li key={stage.name} aria-current={index === i ? "step" : undefined}
                className="border-b-2 border-line pb-2 aria-[current=step]:border-brand aria-[current=step]:text-brand">
                <span className="block size-12 mx-auto"><Sprite species={species} stage={i} /></span>
                <strong>{stage.name}</strong>
                <span className="block">{stage.clears} clears</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted">Your companion appears on your player card. Switch or hide it anytime. Your progress stays with you.</p>
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="flex gap-2">
          {current && <button type="button" disabled={busy} onClick={() => save({ species: null })}
            className="px-3 cursor-pointer text-muted">Hide</button>}
          <button disabled={busy} className="min-h-11 flex-1 rounded bg-action text-white font-bold cursor-pointer disabled:opacity-60">
            {busy ? "Saving…" : current ? "Save companion" : "Adopt " + pets[species].label}
          </button>
        </div>
      </form>
    </QuestDialog>
  );
}

export default function Companion({ player, onSave }) {
  const [open, setOpen] = useState(false);
  const current = player.profile?.companion;
  const total = Number(player.totalQuestsCompleted ?? 0);
  const { index, stage, next, remaining } = growth(total);
  const pet = pets[current?.species];
  if (!pet && !onSave) return null;
  const content = pet ? <>
    <span key={total} className="size-11 shrink-0 motion-safe:animate-[bounce_0.55s_ease-out_1]">
      <Sprite species={current.species} stage={index} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap gap-x-2 items-baseline">
        <b className="truncate text-sm">{current.name || pet.label}</b>
        <span className="text-brand font-bold">{stage.name}</span>
      </span>
      {next && <span className="block h-1 rounded bg-edge/50 my-1 overflow-hidden">
        <span className="block h-full bg-highlight" style={{width: (total - stage.clears) / (next.clears - stage.clears) * 100 + "%"}} />
      </span>}
      <span className="text-muted">{next ? remaining + (remaining === 1 ? " clear" : " clears") + " to " + next.name : "Fully grown · " + total + " clears"}</span>
    </span>
  </> : <>
    <span className="size-9"><Sprite species="sprig" stage={0} /></span>
    <strong className="flex-1">Choose a companion</strong>
  </>;
  const style = "quest-surface flex w-full items-center gap-2 rounded-md px-2 py-1 mb-2 text-xs";
  if (!onSave) return <div className={style}>{content}</div>;
  return <>
    <button type="button" aria-haspopup="dialog" className={style + " text-left cursor-pointer"} onClick={() => setOpen(true)}>
      {content}<span className="text-brand text-xl px-1" aria-hidden="true">›</span>
    </button>
    {open && <Picker current={current} total={total} onSave={onSave} close={() => setOpen(false)} />}
  </>;
}
