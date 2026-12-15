import { useEffect, useRef, useState } from "react";
import QuestDialog from "./QuestDialog";
import Gem from "../assets/icons/gem.svg?react";
import Shard from "../assets/icons/shard.svg?react";
import "./WeeklyBoss.css";

// Each row describes half the sprite, mirrored across its center.
const designs = {
  Nature: ["#6ee7ab", "#055e48", [
    ".......g","...g..gg","...ggggg","...gsggg","...sssss","..aaaaaa",
    ".aawwwaa",".awaaaaa","aaaaaaaa","aaaddaaa","aaaddaaa","aaaaaaad",
    "assaaaad","aaaaaaaa","saaaaass",".sssssss",
  ]],
  Fire: ["#ff9857", "#a03523", [
    "a......g","aa....ga","saa..gaa","ssaassaa",".ssaggag","..ssggag",
    "..aaaaag",".asssssg",".sddddds",".sdwwaad","..sdddda","..gssgsg",
    ".aagsgsg","aaaagsgs","sssasggs","..ssssss",
  ]],
  Ice: ["#78d9ff", "#2861b5", [
    "w.......","aw...w..","aaw..aw.",".aaw.aaa",".saawaaa","..saawaa",
    "wa.saaaw",".waasaaa","..aaddaa",".assswws","wa..saaa","...aasaa",
    "..saasdd","..saaaaa","...swdwd","....ssss",
  ]],
  Darkness: ["#c4a1ff", "#5a35af", [
    ".......g",".g....ga",".gg..gaa",".gaggasa","..gaggag","..ssssss",
    "..sadddd",".saddddd",".sadwaad","ssadddss",".saddddd","..sadddd",
    ".aagssss",".asagssa","asddagaa","s...ssag",
  ]],
};

function Sprite({ element }) {
  const [a, s, rows] = designs[element];
  const colors = { a, s, w: "#fff", d: "#14142e", g: "#ffd478" };
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" shapeRendering="crispEdges" className="size-full">
      {rows.map((row, y) => [...row].map((key, x) => key === "." ? null :
        <path key={y * 8 + x} fill={colors[key]} d={`M${x} ${y}h1v1h-1zM${15-x} ${y}h1v1h-1z`} />
      ))}
    </svg>
  );
}

function remaining(deadline) {
  const mins = Math.ceil((Date.parse(deadline) - Date.now()) / 60000);
  if (mins <= 0) return "Expired";
  return mins >= 1440 ? Math.floor(mins / 1440) + "d " + Math.floor(mins / 60 % 24) + "h"
    : Math.floor(mins / 60) + "h " + mins % 60 + "m";
}

export default function WeeklyBoss({ player, onClaim }) {
  const { name, element, damage, hp, claimed, deadline, rewards } = player.boss;
  const [accent, shade] = designs[element];
  const [time, setTime] = useState(() => remaining(deadline));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setTime(remaining(deadline)), 30000);
    return () => clearInterval(timer);
  }, [deadline]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const previous = useRef(damage);
  const popup = useRef(null);
  const { strike } = player.boss;
  useEffect(() => {
    if (damage > previous.current && strike) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      popup.current?.animate([
        { opacity: 1 }, { opacity: 1, offset: 0.65 },
        { opacity: 0, transform: reduce ? "none" : "translateY(-20px)" },
      ], 1450);
    }
    previous.current = damage;
  }, [damage, strike]);

  const gear = [
    ["Border", player.equipped_border], ["Font", player.equipped_font], ["Theme", player.equipped_theme],
  ].map(([slot, id]) => [slot, player.itemBonuses?.[id] ?? 0]);
  const bonus = Math.min(30, gear.reduce((sum, [, rate]) => sum + rate, 0));
  const won = hp > 0 && damage === hp;
  const left = Number((hp - damage).toFixed(2));
  const health = hp ? left / hp * 100 : 0;
  const style = { "--aura": accent, "--shade": shade };
  const bar = hp && (
    <span className="block rounded-full overflow-hidden bg-white/20 h-1.5">
      <span className="block h-full motion-safe:transition-all duration-500" style={{ width: health + "%", background: accent }} />
    </span>
  );
  return (
    <>
      <button style={style} onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="boss-card relative text-left min-w-0 cursor-pointer text-white rounded-sm p-3 lg:p-4 hover:brightness-110">
        <span className="flex justify-between text-xs font-black tracking-wide uppercase" style={{ color: accent }}>
          Weekly boss <span aria-hidden="true">↗</span>
        </span>
        <span className="hidden lg:flex items-center gap-3 my-3">
          <span className="size-12 shrink-0"><Sprite element={element} /></span>
          <span className="font-black leading-tight">{name}
            <span className="block mt-1 font-medium text-xs text-white/75">{element} · {time}</span>
          </span>
        </span>
        <span className="flex justify-between items-center text-sm font-bold mb-1 mt-1 tabular-nums">
          {claimed ? "Claimed" : won ? "Claim rewards" : hp ? Math.ceil(health) + "% HP" : "Set a schedule"}
          {hp && !won && <span className="hidden lg:inline text-xs font-medium">{left} / {hp}</span>}
        </span>
        {bar}
        <span ref={popup} className="absolute right-2 top-3 rounded bg-black px-2 py-1 text-xs font-black opacity-0 pointer-events-none">
          {strike?.critical && "Crit! "}−{strike?.amount} DMG
        </span>
      </button>
      {open && (
        <QuestDialog title={name} onClose={() => setOpen(false)}>
          <article style={style} className="boss-card text-white p-5 sm:p-6">
            <header className="flex justify-between items-center pr-10 text-xs font-bold">
              <span className="uppercase tracking-widest" style={{ color: accent }}>Weekly boss · {element}</span>
              <span>{time}</span>
            </header>
            <div className="boss-stage my-4">
              <div className={won ? "boss-fallen" : "boss-alive"}><Sprite element={element} /></div>
            </div>
            <h2 className="text-center text-xl font-black">{name}</h2>
            <p className="text-center text-xs my-2 font-bold" style={{ color: accent }}>
              {won ? "Defeated" : hp ? left + " / " + hp + " HP" : "Schedule a quest this week to begin."}
            </p>
            {bar}
            <div className="mt-4 flex justify-between text-sm font-bold">
              <span>{damage} damage dealt</span><span>+{bonus}% equipment</span>
            </div>
            <div className="grid grid-cols-3 gap-1 mt-2 text-center text-xs text-white/80">
              {gear.map(([slot, rate]) => <span key={slot} className="rounded bg-white/10 py-2">{slot} +{rate}%</span>)}
            </div>
            <details className="mt-3 text-xs leading-relaxed text-white/80">
              <summary className="cursor-pointer font-bold">Damage breakdown</summary>
              <p className="mt-2">Quest +10 · Perfect Day +25 · Weekly mission +30 · Every seventh day in a quest streak +20.</p>
              <p>R +2%, SR +5%, SSR +10% per slot, capped at 30%. Each hit has a 10% chance to double. HP locks on your first hit.</p>
            </details>
            <div className="flex flex-wrap justify-around gap-2 py-4 mt-4 border-t border-white/20 text-xs font-bold">
              <span className="flex items-center gap-1"><Gem className="size-4" />{rewards.gems} gems</span>
              <span className="flex items-center gap-1"><Shard className="size-4" />{rewards.shards} shards</span>
              <span>🎟 {rewards.tickets} ticket</span>
            </div>
            <button disabled={!won || claimed || busy || time === "Expired"}
              onClick={async () => {
                setBusy(true);
                setError("");
                try { await onClaim(); }
                catch (err) { setError(err.message || "Could not claim rewards."); }
                finally { setBusy(false); }
              }}
              className="w-full rounded-sm py-3 font-black text-sm text-slate-950 cursor-pointer disabled:opacity-70 disabled:cursor-default"
              style={{ backgroundColor: accent }}>
              {claimed ? "Rewards claimed" : busy ? "Claiming…" : won ? "Claim rewards" : "Defeat to unlock"}
            </button>
            <p role="status" className="text-center text-xs text-white/80 mt-2">{error || (claimed ? "Use your ticket in the shop." : "Claim before Monday’s reset.")}</p>
          </article>
        </QuestDialog>
      )}
    </>
  );
}
