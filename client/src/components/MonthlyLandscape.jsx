export default function MonthlyLandscape({ poster = false }) {
  return (
    <svg aria-hidden="true" className={poster ? undefined : "absolute inset-0 size-full"} width="400" height="154" viewBox="0 0 400 154" preserveAspectRatio="none" shapeRendering="crispEdges">
      <path fill="#123d43" d="M0 0h400v154H0z" />
      <path fill="#286064" d="M0 141h112v-6h56v-9h34v-12h22v-12h21V86h24V75h19v24h40V80h27V65h20V53h25v101H0z" />
      <path fill="#fff0b9" d="M265 12h16v4h6v6h4v16h-4v6h-6v4h-16v-4h-6v-6h-4V22h4v-6h6z" />
      <path fill="#c3efdf" d="M220 16h3v3h-3zM250 65h3v3h-3zM312 24h4v4h-4zM359 33h3v3h-3zM242 44h2v2h-2zM76 130h3v3h-3z" />
      {[[235,93,1.2],[387,59,2.2],[361,102,1],[193,109,.9]].map(([x,y,s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path fill="#0d353b" d="M0 0h4v7h4v6h4v6H8v3h7v7h4v7H-15v-7h4v-7h7v-3h-4v-6h4V7h4z"/>
          <path fill="#96d3c8" d="M0 0h4v7h4v4H0v4h-6v-3h2V7h4zm-4 22h8v3h-8v3h-7v-3h7z"/>
        </g>
      ))}
      <path fill="#86c6c0" d="M0 147h110v-5h66v-5h72v-7h107v6h45v18H0z"/>
      <path fill="#def7ef" d="M0 147h110v-5h66v-5h72v-7h107v6h45v5h-80v-5h-60v6h-68v5h-72v4H0z"/>
    </svg>
  );
}
