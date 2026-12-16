const pets = {
  sprig: { coat: "#83cf63", shade: "#358951", light: "#edffa1" },
  ember: { coat: "#ff984a", shade: "#c74538", light: "#ffe494" },
  ripple: { coat: "#58cbe9", shade: "#4966bf", light: "#c0fff6" },
};

const skins = {
  polar: { coat: "#e4faff", shade: "#6683cd", light: "#9af5ff", scarf: "#4553a6" },
  rose: { coat: "#ff9cb1", shade: "#b32d64", light: "#fff2da", scarf: "#a4124a" },
  clover: { coat: "#40bd86", shade: "#186945", light: "#fffec3", scarf: "#f7cd38" },
  rain: { coat: "#a8bbde", shade: "#536287", light: "#e2faff", scarf: "#ffe15c" },
  blossom: { coat: "#ffbfd6", shade: "#bf6a98", light: "#fffbeb", scarf: "#399369" },
  sun: { coat: "#ffdc58", shade: "#ea722c", light: "#fff9cf", scarf: "#087e97" },
  coral: { coat: "#ff9579", shade: "#d15873", light: "#ffe6ab", scarf: "#097e80" },
  dusk: { coat: "#ba8af1", shade: "#663cab", light: "#ffeaca", scarf: "#ea5f77" },
  maple: { coat: "#fca044", shade: "#ba4529", light: "#ffdf8b", scarf: "#99412e" },
  phantom: { coat: "#8176ab", shade: "#352951", light: "#b5ffce", scarf: "#6dfa96" },
  storm: { coat: "#67759b", shade: "#383862", light: "#ffe480", scarf: "#efb830" },
  frostleaf: { coat: "#9de8ec", shade: "#35889d", light: "#f5fffa", scarf: "#cc3948" },
};

export default function CompanionSprite({ species, stage, skin }) {
  const { coat, shade, light, scarf } = skins[skin] ?? pets[species];
  return (
    <svg viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true" className="size-full">
      <path fill="#16182f" opacity=".16" d="M5 21h14v2H5z" />
      {stage === 2 && <path fill="#ffc438" d="M1 8h1V6h1v2h1v1H3v2H2V9H1zM19 3h2V1h1v2h2v1h-2v2h-1V4h-2z" />}
      <g transform={stage === 0 ? "translate(3 5) scale(.75)" : undefined}>
        {species === "sprig" && <>
          <path fill={skin === "frostleaf" ? "#33b998" : shade} d="M11 10V6H8V5H6V2h4v1h2v2h1V3h2V2h4v3h-2v1h-3v2h-1v2z" />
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
        {(stage > 0 || scarf) && <path fill={scarf ?? (stage === 2 ? "#ffca37" : "#a23165")} d="M6 16h12v2H9v2H7v1H4v-2h2z"/>}
        {scarf && <path fill="#ffda69" d="M14 16h2v2h-2z"/>}
        {stage === 2 && <path fill="#ffdf56" d="M9 4h1v1h1V3h2v2h1V4h1v4H9z"/>}
      </g>
    </svg>
  );
}
