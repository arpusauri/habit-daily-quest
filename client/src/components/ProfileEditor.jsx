import { useState } from "react";
import { Landscape, Portrait } from "./ProfileArt";
import { ITEM_NAME_MAP } from "./itemNames";

const groups = {
  Identity: ["avatar", "title"],
  Banner: ["banner"],
  Badges: [],
};
const fields = {
  avatar: ["Avatar", "Initial"], title: ["Player title", "None"],
  banner: ["Banner", "None"],
};

function requirement(option, player, badges) {
  if (option.level && player.level < option.level) return "Level " + option.level;
  if (option.item && !player.inventory.includes(option.item)) return ITEM_NAME_MAP[option.item];
  if (option.achievement) {
    const badge = badges.find(b => b.id === option.achievement);
    if (!badge?.unlocked) return badge?.description || "Achievement required";
  }
  return "";
}

export default function ProfileEditor({ player, draft, setDraft, badges, onSave, onCancel, busy, setBusy }) {
  const [group, setGroup] = useState("Identity");

  const [error, setError] = useState("");
  const { profile, pins } = draft;
  const earned = badges.filter(b => b.unlocked);
  const optionStyle = "cursor-pointer rounded-sm border border-line px-2 py-2 text-xs font-semibold hover:border-muted aria-pressed:border-[var(--ink)] aria-pressed:bg-board aria-pressed:text-brand aria-pressed:ring-1 aria-pressed:ring-[var(--ink)] disabled:cursor-not-allowed disabled:bg-board disabled:text-muted";

  function choose(key, value) {
    const next = { ...profile };
    if (value) next[key] = value;
    else delete next[key];
    setDraft({ ...draft, profile: next });
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave(draft);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="border-t border-line bg-panel text-copy">
      <fieldset disabled={busy} className="min-w-0">
        <div className="sticky top-12 z-10 grid grid-cols-3 border-b border-line bg-panel px-2">
          {Object.keys(groups).map(name => (
            <button key={name} type="button" aria-pressed={name === group} onClick={() => setGroup(name)}
              className="min-h-11 cursor-pointer border-b-[3px] border-transparent text-xs font-bold hover:bg-board aria-pressed:border-[var(--highlight)] aria-pressed:text-brand">
              {name}
            </button>
          ))}
        </div>
        <div key={group} className="space-y-4 p-4">
          {group === "Identity" && (
            <label className="block text-xs font-bold">
              <span className="flex justify-between">Public bio <span className="font-normal">{Array.from(profile.bio || "").length}/100</span></span>
              <input type="text" value={profile.bio || ""} placeholder="A little about yourself"
                onChange={e => choose("bio", Array.from(e.target.value).slice(0, 100).join(""))}
                className="mt-1 w-full rounded-sm border border-edge p-2 text-base font-normal focus:outline-[var(--ink)] sm:text-sm" />
            </label>
          )}
          {groups[group].map(key => (
            <fieldset key={key}>
              <legend className="mb-2 text-xs font-bold">{fields[key][0]}</legend>
              <div className={`grid gap-2 ${key === "avatar" ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2"}`}>
                {[{ id: "", label: fields[key][1] }, ...player.profileOptions[key]].map(option => {
                  const locked = requirement(option, player, badges);
                  return (
                    <button type="button" key={option.id} aria-pressed={(profile[key] || "") === option.id}
                      className={optionStyle} disabled={!!locked} onClick={() => choose(key, option.id)}>
                      {key === "avatar" && <span className="mx-auto mb-1 grid size-9 place-items-center text-xl"><Portrait avatar={option.id} username={player.username} /></span>}
                      {key === "banner" && option.id && <span className="mb-1 block h-8 overflow-hidden rounded-sm"><Landscape banner={option.id} /></span>}
                      {option.label || option.id}
                      {locked && <span className="mt-1 block text-[10px] font-normal leading-tight">Requires {locked}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {group === "Badges" && (
            <>
              <p className="text-xs font-semibold">Pinned {pins.length}/3 · Select in display order. Tap again to remove.</p>
              {earned.length === 0 && <p className="text-sm">Complete a quest to unlock your first badge.</p>}
              <div className="grid grid-cols-2 gap-2">
                {earned.map(b => {
                  const index = pins.indexOf(b.id);
                  return (
                    <button key={b.id} type="button" className={optionStyle} aria-pressed={index >= 0}
                      disabled={index < 0 && pins.length >= 3} onClick={() => setDraft({
                        profile, pins: index >= 0 ? pins.filter(id => id !== b.id) : [...pins, b.id],
                      })}>
                      {index >= 0 && (index + 1) + ". "}{b.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
        {error && <p role="alert" className="px-4 pb-2 text-sm text-danger">{error}</p>}
        <div className="sticky bottom-0 flex items-center gap-2 border-t border-line bg-panel p-3 text-xs font-bold">
          <button type="button" className="mr-auto cursor-pointer p-2 hover:underline" onClick={() => setDraft({ profile: {}, pins: [] })}>Reset</button>
          <button type="button" className="min-h-10 cursor-pointer rounded-sm border border-edge px-3" onClick={onCancel}>Cancel</button>
          <button type="submit" className="min-h-10 cursor-pointer rounded-sm bg-[var(--ink)] px-4 text-white disabled:opacity-60">{busy ? "Saving..." : "Save changes"}</button>
        </div>
      </fieldset>
    </form>
  );
}
