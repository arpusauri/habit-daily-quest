import { useState } from "react";
import QuestDialog from "./QuestDialog";
import { growth, stages } from "./companionGrowth";
import Sprite from "./CompanionSprite";

const pets = {
  sprig: { label: "Sprig", kind: "Leaf sprite" },
  ember: { label: "Ember", kind: "Fire fox" },
  ripple: { label: "Ripple", kind: "Tide drake" },
};

function Picker({ current, total, skins, onSave, close }) {
  const [species, setSpecies] = useState(current?.species ?? "sprig");
  const [selected, setSelected] = useState(current?.skin);
  const available = skins.filter(s => s.species === species);
  const skin = available.find(s => s.id === selected)?.id;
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
        save({ species, name: name.trim(), skin });
      }}>
        <h2 className="pr-10 font-black text-lg">Choose a companion</h2>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(pets).map(([id, pet]) => (
            <button key={id} type="button" disabled={busy} aria-pressed={species === id} onClick={() => setSpecies(id)}
              className="rounded-lg border border-edge bg-sunken p-1 pb-2 cursor-pointer aria-pressed:ring-2 aria-pressed:ring-brand aria-pressed:bg-tint">
              <span className="block mx-auto max-w-16"><Sprite species={id} stage={index} skin={id === species ? skin : undefined} /></span>
              <strong>{pet.label}</strong>
              <span className="block text-[11px] text-muted">{pet.kind}</span>
            </button>
          ))}
        </div>
        {available.length > 0 && <fieldset>
          <legend className="mb-2 text-xs font-bold">Companion skin</legend>
          <div className="grid grid-cols-2 gap-2">
            {[{ id: undefined, name: "Original" }, ...available].map(option => (
              <button key={option.id ?? "original"} type="button" disabled={busy} aria-pressed={skin === option.id}
                onClick={() => setSelected(option.id)}
                className="flex gap-1 items-center border border-line rounded text-xs font-bold p-1 cursor-pointer aria-pressed:border-brand aria-pressed:bg-tint">
                <span className="size-9 shrink-0"><Sprite species={species} stage={index} skin={option.id} /></span>
                {option.name}
              </button>
            ))}
          </div>
        </fieldset>}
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
                <span className="block size-12 mx-auto"><Sprite species={species} stage={i} skin={skin} /></span>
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
      <Sprite species={current.species} stage={index} skin={current.skin} />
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
    {open && <Picker current={current} total={total} skins={player.questProgress?.monthly?.skins ?? []}
      onSave={onSave} close={() => setOpen(false)} />}
  </>;
}
