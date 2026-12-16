// Each row draws the left half of a mirrored raid sprite.
const sprites = {
  titan: {
    colors: ["#512641", "#b44332", "#fb923c", "#fff19c"],
    rows: [
      "       33 ", "  3   3223", "  23 32222", "  12321111",
      "   1223441", "  33121112", " 322211222", "3222211111",
      "2111222324", "1122111234", " 211212123", " 1112 2111",
      " 1221 1222", " 1111 1111",
    ],
  },
  kraken: {
    colors: ["#27245d", "#14769b", "#2dd4bf", "#ffdc73"],
    rows: [
      "       333", "     33323", "    333322", "    332222",
      " 3   31112", "32   21441", "32 3 22111", " 323 12222",
      "  22223212", " 321121232", "32  23 231", "2 32 2  23",
      "  2 32 32 ", "     32  3",
    ],
  },
  moth: {
    colors: ["#392561", "#8654cc", "#e8b4ff", "#9cfff3"],
    rows: [
      "       4  ", "33      3 ", "32333    3", "2322233 14",
      " 321112311", "  21441223", "   2112341", "    332213",
      "   3212312", "  321412 1", "  32223  1", "  3233    ",
      "  33      ", "  4       ",
    ],
  },
};

export default function RaidArt({ id }) {
  const sprite = sprites[id];
  if (!sprite) return id === "drakes" ? <TwinPeaks /> : null;
  return (
    <svg aria-hidden="true" viewBox="0 0 20 14" className="w-full" shapeRendering="crispEdges">
      {sprite.rows.map((row, y) => Array.from(row, (cell, x) => cell !== " " && (
        <path key={x} fill={sprite.colors[Number(cell) - 1]}
          d={`M${x} ${y}h1v1h-1zM${19-x} ${y}h1v1h-1z`} />
      )))}
    </svg>
  );
}

function TwinPeaks() {
  return (
    <svg aria-hidden="true" viewBox="0 0 74 44" className="w-full shrink-0" shapeRendering="crispEdges">
      <path fill="#342861" d="M6 42V30h9V17h13v7h6v8h6v-8h6v-7h13v13h9v12z" />
      {[false,true].map(right => (
        <g key={String(right)} transform={right ? "translate(74 0) scale(-1 1)" : undefined}>
          <path fill={right ? "#38bdf8" : "#a78bfa"} d="M2 1h5v5h5v5h11V7h4V4h4v10h-3v5h6v11h-9v6H14v-5H9V20H5V11H2z"/>
          <path fill={right ? "#075985" : "#5b21b6"} d="M5 14h5v5h4v7h6v5h8v5H14v-5H9V20H5z"/>
          <path fill="#121429" d="M14 15h6v3h6v5h-9v-4h-3zM27 25h4v3h-4z"/>
          <path fill="#fde68a" d="M19 19h5v3h-5z"/>
          <path fill="white" d="M22 30h4v4h-4z"/>
        </g>
      ))}
    </svg>
  );
}

