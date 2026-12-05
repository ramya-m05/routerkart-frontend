/**
 * Animated FTTH illustration for the GPON/XPON hero slide: light pulses run from the OLT,
 * through a splitter, to ONTs whose LEDs blink. Pure SVG + CSS, no image download,
 * so it is the fastest possible LCP element. Decorative (aria-hidden).
 */
const ONTS = [70, 160, 250, 340];
const SPLIT = { x: 270, y: 205 };

function branch(y) {
  return `M ${SPLIT.x + 26} ${SPLIT.y} C ${SPLIT.x + 90} ${SPLIT.y}, ${SPLIT.x + 90} ${y}, 440 ${y}`;
}

export default function FiberScene({ accent = "#5EEAD4" }) {
  const trunk = `M 150 ${SPLIT.y} L ${SPLIT.x - 26} ${SPLIT.y}`;
  return (
    <svg
      className="rk-fiber"
      viewBox="0 0 600 410"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id="rkDots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="rgba(255,255,255,0.08)" />
        </pattern>
        <filter id="rkGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="rkDevice" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2a2a" />
          <stop offset="1" stopColor="#151515" />
        </linearGradient>
      </defs>

      <rect width="600" height="410" fill="url(#rkDots)" />

      {/* Fibre: base lines + moving light */}
      <g fill="none" strokeLinecap="round">
        <path d={trunk} stroke="rgba(255,255,255,0.14)" strokeWidth="3" />
        {ONTS.map((y) => (
          <path key={`b${y}`} d={branch(y)} stroke="rgba(255,255,255,0.14)" strokeWidth="2.5" />
        ))}
        <path d={trunk} className="rk-pulse" stroke={accent} strokeWidth="3" filter="url(#rkGlow)" />
        {ONTS.map((y, i) => (
          <path
            key={`p${y}`}
            d={branch(y)}
            className="rk-pulse"
            stroke={i % 2 ? "#FEE12B" : accent}
            strokeWidth="2.5"
            filter="url(#rkGlow)"
            style={{ animationDelay: `${0.35 + i * 0.22}s` }}
          />
        ))}
      </g>

      {/* OLT */}
      <g className="rk-float" style={{ animationDelay: "0.4s" }}>
        <rect x="40" y="160" width="110" height="90" rx="14" fill="url(#rkDevice)" stroke="rgba(255,255,255,0.18)" />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={56 + i * 21} y="178" width="14" height="9" rx="2" fill="rgba(255,255,255,0.12)" />
        ))}
        <circle cx="62" cy="230" r="4" fill={accent} className="rk-led" />
        <circle cx="76" cy="230" r="4" fill="#22c55e" />
        <text x="95" y="234" fill="rgba(255,255,255,0.7)" fontSize="13" fontWeight="800" fontFamily="DM Sans, sans-serif">OLT</text>
      </g>

      {/* Splitter */}
      <g>
        <rect x={SPLIT.x - 26} y={SPLIT.y - 20} width="52" height="40" rx="10" fill="url(#rkDevice)" stroke={accent} strokeOpacity="0.55" />
        <text x={SPLIT.x} y={SPLIT.y + 5} textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="11" fontWeight="800" fontFamily="DM Sans, sans-serif">1:4</text>
        <text x={SPLIT.x} y={SPLIT.y + 40} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="10" fontWeight="700" fontFamily="DM Sans, sans-serif" letterSpacing="1.5">SPLITTER</text>
      </g>

      {/* ONTs */}
      {ONTS.map((y, i) => (
        <g key={`o${y}`} className="rk-float" style={{ animationDelay: `${i * 0.6}s` }}>
          <line x1="470" y1={y - 22} x2="464" y2={y - 42} stroke="rgba(255,255,255,0.35)" strokeWidth="3" strokeLinecap="round" />
          <line x1="540" y1={y - 22} x2="546" y2={y - 42} stroke="rgba(255,255,255,0.35)" strokeWidth="3" strokeLinecap="round" />
          <rect x="440" y={y - 22} width="120" height="44" rx="12" fill="url(#rkDevice)" stroke="rgba(255,255,255,0.18)" />
          <circle cx="458" cy={y} r="3.5" fill="#22c55e" />
          <circle cx="472" cy={y} r="3.5" fill={accent} className="rk-led" style={{ animationDelay: `${i * 0.3}s` }} />
          <circle cx="486" cy={y} r="3.5" fill="#FEE12B" className="rk-led" style={{ animationDelay: `${0.5 + i * 0.25}s` }} />
          <text x="545" y={y + 4} textAnchor="end" fill="rgba(255,255,255,0.65)" fontSize="11" fontWeight="800" fontFamily="DM Sans, sans-serif">ONT</text>
        </g>
      ))}

      <style>{`
        .rk-pulse { stroke-dasharray: 18 110; stroke-dashoffset: 128; animation: rkFlow 2.2s linear infinite; }
        @keyframes rkFlow { to { stroke-dashoffset: 0; } }
        .rk-led { animation: rkBlink 1.4s steps(2, jump-none) infinite; }
        @keyframes rkBlink { 50% { opacity: 0.25; } }
        .rk-float { animation: rkFloat 5s ease-in-out infinite; transform-box: fill-box; }
        @keyframes rkFloat { 50% { transform: translateY(-5px); } }
        @media (prefers-reduced-motion: reduce) {
          .rk-pulse, .rk-led, .rk-float { animation: none; }
          .rk-pulse { stroke-dasharray: none; stroke-opacity: 0.5; }
        }
      `}</style>
    </svg>
  );
}
