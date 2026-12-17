import { useEffect, useRef, useState } from "react";
import { label } from "./activity";
import MonthlyLandscape from "./MonthlyLandscape";
import CompanionSprite from "./CompanionSprite";

function RecapCard({ recap, poster }) {
  const { month, through, partial, clears, active, best, wins, skin, species, goal } = recap;
  const stats = [[clears, "Quests cleared"], [active, "Active days"], [best, "Best streak · days"], [wins, "Weekly Boss wins"]];
  const name = label(through, { month: "long" });
  const status = active >= goal ? "Consistency complete" : active + " of " + goal + " active days";
  return (
    <svg ref={poster} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 478" width="1200" height="1434"
      className="w-full h-auto rounded-xl shadow-sm" fontFamily="system-ui,sans-serif" fontWeight="800"
      role="img" aria-label={name + " " + month.slice(0,4) + ". " + stats.map(([v,k]) => k + " " + v).join(", ") + ". " + status}>
      <rect width="400" height="478" fill="#123d43" />
      <MonthlyLandscape poster />
      <svg x="255" y="33" width="114" height="114">
        <CompanionSprite species={species} skin={skin} stage={1} />
      </svg>
      <text x="22" y="31" fontSize="12" letterSpacing="2" fill="#c7f3cc">GAMBIT / {month.slice(0,4)}</text>
      <text x="20" y="76" fontSize="34" letterSpacing="-1" fill="#fff">{name}</text>
      <text x="22" y="101" fontSize="15" fill="#def7ef">{partial ? "My month so far" : "My monthly recap"}</text>
      {stats.map(([value, title], i) => (
        <g key={title} transform={`translate(${20 + 184*(i%2)} ${179 + 106*Math.floor(i/2)})`}>
          <rect width="176" height="98" rx="10" fill="#205056" />
          <text x="16" y="47" fontSize="36" fill="#f9f5d6">{value}</text>
          <text x="16" y="75" fontSize="13" fill="#d4eee6">{title}</text>
        </g>
      ))}
      <text x="21" y="420" fontSize="14" fill="#fff">{status}</text>
      <text x="379" y="420" textAnchor="end" fontSize="12" fill="#b8ddd2">
        {label(through, { month: "short" })} 1–{Number(through.slice(-2))}
      </text>
      {Array.from({ length: goal }, (_, i) => (
        <rect key={i} x={21 + i*360/goal} y="436" width={360/goal-3} height="11" rx="2"
          fill={i < active ? "#b2eb97" : "#427276"} />
      ))}
    </svg>
  );
}

// Prepare the file locally before a tap so native sharing keeps its user gesture.
async function renderPng(svg, month) {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d").drawImage(image, 0, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG unavailable");
  return new File([blob], "gambit-recap-" + month + ".png", { type: "image/png" });
}

function Preview({ recap }) {
  const poster = useRef(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    renderPng(poster.current, recap.month).then(result => {
      if (!cancelled) setFile(result);
    }).catch(() => {
      if (!cancelled) setError("Could not create the PNG. Reopen Recap to try again.");
    });
    return () => { cancelled = true; };
  }, [recap.month]);

  function download() {
    const link = document.createElement("a");
    link.download = file.name;
    link.href = URL.createObjectURL(file);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  async function share() {
    setError("");
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name !== "AbortError") setError("Could not share this file. Save the PNG to share it manually.");
    }
  }

  return (
    <section aria-label="Monthly recap" className="mx-auto max-w-[400px] space-y-3">
      <RecapCard poster={poster} recap={recap} />
      <div className="flex gap-2">
        <button disabled={!file} aria-busy={!file && !error} onClick={download}
          className="flex-1 min-h-11 cursor-pointer rounded-md bg-action text-white text-sm font-bold hover:bg-action-hover disabled:opacity-50">
          {file || error ? "Save recap as PNG" : "Preparing PNG…"}
        </button>
        {file && navigator.share && navigator.canShare?.({files: [file]}) &&
          <button onClick={share} className="px-5 rounded-md border border-edge bg-panel hover:bg-tint font-bold text-sm text-brand cursor-pointer">Share</button>}
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <p className="text-xs text-muted leading-relaxed">Only this card is shared. Quest names, notes and account details stay private. Best streak counts consecutive active days within the month.</p>
    </section>
  );
}

export default function MonthlyRecap({ recap }) {
  // Invalidate any pending export when the month or its totals change.
  return <Preview key={JSON.stringify(recap)} recap={recap} />;
}
