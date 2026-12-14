import { useId } from "react";
import "./ProfileArt.css";

// Hand-drawn sprites. Each row is one pixel high.
const sprites = {
  fox: ["#ff803b", "#fff3da", [
    "x........x","xx......xx","xax....xax","xaaaaaaaax",
    "xaaaaaaaax","xaaxaaxaax","xbaxbbxabx","xbbbbbbbbx",".xbbxxbbx.","..xxxxxx..",
  ]],
  frog: ["#75d85f", "#f0ffac", [
    ".xx....xx.","xaax..xaax","xaxaxxaxax","xaaaaaaaax",
    "xaaaaaaaax","xaaaxxaaax","xabbbbbbax",".xbbbbbbx.","..xxxxxx..",
  ]],
  cat: ["#8487bf", "#fff2cc", [
    ".x......x.",".xx....xx.",".xaxxxxax.",".xaaaaaax.","xaaxaaxaax",
    "xaabbbbaax","xbabxxbabx",".xbbbbbbx.","..xxxxxx..",
  ]],
  owl: ["#9d634a", "#ffdf97", [
    "x........x","xx......xx","xaxxxxxxax","xaabbaabax","xbbbaabbbx",
    "xbxbaabxbx","xbbbaabbbx",".xaabbaax.",".xaabbaax.","..xxxxxx..",
  ]],
  bunny: ["#ff9cb7", "#fff1ec", [
    ".xx....xx.",".xax..xax.",".xax..xax.",".xaxxxxax.",".xaaaaaax.",
    "xaaxaaxaax","xabbbbbbax","xbabxxbabx",".xbbbbbbx.","..xxxxxx..",
  ]],
  bot: ["#253758", "#45ffc4", [
    "....bb....","....xx....",".xxxxxxxx.","xaaaaaaaax","xabbaabbax",
    "xabbaabbax","xaaaaaaaax",".xxbbbbxx.","..xxxxxx..",
  ]],
  lion: ["#c46924", "#ffda6e", [
    "..xx..xx..",".xaaxxaax.","xaabbbbaax","xabbbbbbax","xabxbbxbax",
    "xabbbbbbax","xabbxxbbax",".xaabbaax.",".xaaaaaax.","..xxxxxx..",
  ]],
};

export function Portrait({ avatar, username }) {
  if (!sprites[avatar]) return username?.[0]?.toUpperCase();
  const [a, b, rows] = sprites[avatar];
  const palette = { a, b, x: "#242434" };
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className="size-full" aria-hidden="true">
      {rows.map((row, y) => Array.from(row, (cell, x) => cell !== "." && (
        <rect key={x} x={x + 1} y={y + 1} width="1" height="1" fill={palette[cell]} />
      )))}
    </svg>
  );
}

const skies = {
  meadow: ["#79cce7", "#fffbd1", "#82c774", "#3c9566", "#19584b"],
  sunset: ["#a661a5", "#ffbd82", "#e87b73", "#92466d", "#4d315b"],
  summit: ["#4a81cd", "#dbfaf7", "#8bb7dc", "#4277a7", "#203356"],
  moon: ["#151935", "#6862a5", "#4a4980", "#292c53", "#14182f"],
  stars: ["#181439", "#ffaf5a", "#ab5470", "#562a62", "#251f40"],
  aurora: ["#181443", "#47efd5", "#5c80ad", "#235681", "#18284f"],
};

export function Landscape({ banner }) {
  const id = useId();
  if (!skies[banner]) return null;
  const [sky, haze, far, near, trees] = skies[banner];
  return (
    <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 440 88" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={sky} /><stop offset="1" stopColor={haze} />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M0 0h440v88H0z" />
      {banner === "aurora" && <path fill="#73ffbf" opacity=".45" d="M0 0Q60 70 160 14T370 25Q230-10 140 45T0 0" />}
      {["moon","stars","aurora"].includes(banner) && Array.from({ length: 37 }, (_, i) => (
        <circle key={i} cx={i * 73 % 439} cy={i * i * 13 % 56} r={i % 5 ? 0.65 : 1.35} fill="#fffbdd" />
      ))}
      {banner === "stars" && <path stroke="#fff1ae" strokeWidth="2" d="M145 -4L85 28M232 5l-30 16" />}
      <circle cx="300" cy="35" r="21" fill="#fff7cc" opacity=".22" />
      <circle cx="300" cy="35" r="16" fill="#fff7cc" />
      {banner === "moon" && <circle cx="307" cy="30" r="14" fill="#373968" />}
      <path fill={far} d="M0 42l40 10 42-21 61 23 59-36 66 41 28-11 31 9 39-27 74 24v34H0z" />
      {banner === "summit" && <path fill="#f1fffd" d="M166 40l36-22 34 21-25-8-9 6-7-7zM340 48l26-18 34 11-30-3-4 5-6-4z" />}
      <path fill={near} d="M0 25l37 11 39 23 66-15 59 19 51-8 36 10 72-11 80-35v69H0z" />
      <path fill={trees} d="M0 55l80 8 78 19 97-7 77-10 108-28v51H0z" />
      {[12,31,47,73,104,128,327,349,378,396,412,431].map((x,i) => (
        <path key={x} transform={`translate(${x} ${x > 300 ? 66 - (x - 327) / 4 : 59 + x / 7}) scale(${0.6 + i % 3 * 0.23})`}
          fill={trees} d="M-2 3v-6h-10l7-12h-4l6-11h-3l6-13 6 13H3l6 11H5l7 12H2v6z" />
      ))}
    </svg>
  );
}
