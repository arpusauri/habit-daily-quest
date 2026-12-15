import { useState } from "react";
import { rate } from "./activity";

export default function ProgressCard({ report, title, start }) {
  const [error, setError] = useState(false);
  function download(event) {
    setError(false);
    try {
      const styles = getComputedStyle(event.currentTarget);
      const color = name => styles.getPropertyValue("--" + name).trim();
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 640;
      const ctx = canvas.getContext("2d");
      const background = ctx.createLinearGradient(0, 0, 1080, 640);
      background.addColorStop(0, color("panel"));
      background.addColorStop(1, color("tint"));
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 1080, 640);
      const text = (value, x, y, size, ink) => {
        ctx.fillStyle = color(ink);
        ctx.font = "bold " + size + "px sans-serif";
        ctx.fillText(value, x, y);
      };
      text("GAMBIT   /   QUEST REPORT", 60, 82, 28, "brand");
      text(title, 60, 160, 52, "copy");
      const items = [[report.total,"Quests cleared"], [rate(report.done,report.due),"Tracked rate"],
        [report.days.filter(d => d.count).length,"Active days"]];
      items.forEach(([value, name], i) => {
        text(value, 60 + 340*i, 300, 76, "brand");
        text(name, 60 + 340*i, 352, 28, "muted");
      });
      const max = Math.max(1, ...report.days.map(day => day.count));
      const width = 960 / report.days.length;
      report.days.forEach(({count, future}, i) => {
        ctx.fillStyle = color(future ? "line" : count ? "action" : "edge");
        const height = Math.max(5, count * 140 / max);
        ctx.fillRect(60 + i*width, 554-height, width-6, height);
      });
      text("Daily completions", 60, 600, 22, "muted");
      const link = document.createElement("a");
      link.download = "gambit-" + start + ".png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch {
      setError(true);
    }
  }
  return <div>
    <button onClick={download} className="rounded-sm border border-edge bg-panel hover:bg-tint px-3 py-2 text-xs text-brand font-bold cursor-pointer"
      title="Save a PNG with totals only. Quest names stay private.">Download card ↓</button>
    {error && <p role="alert" className="text-xs text-danger">Could not save card.</p>}
  </div>;
}
