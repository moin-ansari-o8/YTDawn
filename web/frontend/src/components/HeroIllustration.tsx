// Hand-drawn style illustration for the right column (shown before a link is pasted).
// Same visual grammar as right-land.png: ink outlines (3px, round caps), pastel fills,
// a flow "video -> frames -> qualities", a speech bubble, a stack of labelled "books".
const ink = { stroke: '#161616', strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

const books = [
  { y: 300, fill: '#FFD43B', label: '2160p · 4K', x: 268 },
  { y: 352, fill: '#F77DB2', label: '1080p · FULL HD', x: 250 },
  { y: 404, fill: '#6C8CFF', label: '720p · HD', x: 262, light: true },
  { y: 456, fill: '#5BC54A', label: 'MP3 · 320K', x: 244 },
];

export function HeroIllustration() {
  return (
    <svg viewBox="0 0 640 540" className="h-full w-full" role="img" aria-label="A video turning into a stack of quality options">
      {/* browser window with a play button */}
      <g className="animate-float-slow" style={{ transformOrigin: '130px 120px' }}>
        <rect x="34" y="40" width="220" height="160" rx="14" fill="#C9BAFF" {...ink} transform="translate(8 8)" />
        <rect x="34" y="40" width="220" height="160" rx="14" fill="#FFFDF8" {...ink} />
        <path d="M34 72 H254" {...ink} />
        <rect x="34" y="40" width="220" height="32" rx="14" fill="#DCECFF" {...ink} />
        <circle cx="56" cy="56" r="5" fill="#FF5C5C" stroke="#161616" strokeWidth="2" />
        <circle cx="74" cy="56" r="5" fill="#FFD43B" stroke="#161616" strokeWidth="2" />
        <circle cx="92" cy="56" r="5" fill="#5BC54A" stroke="#161616" strokeWidth="2" />
        <rect x="104" y="98" width="80" height="62" rx="16" fill="#FF5C5C" {...ink} />
        <path d="M134 113 L158 129 L134 145 Z" fill="#FFFDF8" {...ink} strokeWidth={2.5} />
      </g>
      <text x="120" y="236" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="15" fill="#161616" transform="rotate(-4 120 236)">your link</text>

      {/* arrow */}
      <path d="M276 120 C300 112 318 112 340 120 M330 110 L341 120 L329 129" fill="none" {...ink} />

      {/* film frames */}
      <g>
        <rect x="356" y="62" width="128" height="104" rx="10" fill="#FFFDF8" {...ink} />
        {[0, 1, 2].map((i) => (
          <rect key={i} x={368 + i * 38} y="84" width="30" height="60" rx="4" fill={['#9BB0FF', '#8B83F0', '#F77DB2'][i]} stroke="#161616" strokeWidth="2.5" />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={i} x={366 + i * 20} y="68" width="10" height="8" rx="2" fill="#161616" />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={i} x={366 + i * 20} y="152" width="10" height="8" rx="2" fill="#161616" />
        ))}
      </g>
      <text x="380" y="196" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="15" fill="#161616">streams</text>

      {/* speech bubble */}
      <g transform="rotate(-5 560 120)">
        <path d="M512 52 H618 a12 12 0 0 1 12 12 V150 a12 12 0 0 1 -12 12 H560 L540 186 L544 162 H512 a12 12 0 0 1 -12 -12 V64 a12 12 0 0 1 12 -12 Z" fill="#FFFDF8" {...ink} />
        <text fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="17" fill="#161616">
          <tspan x="516" y="88">SAME VIDEO.</tspan>
          <tspan x="516" y="112">BETTER</tspan>
          <tspan x="516" y="136">QUALITY.</tspan>
        </text>
        <path d="M516 146 C548 140 580 142 612 138" stroke="#6C8CFF" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* down arrow into the stack */}
      <path d="M420 206 C424 236 410 262 392 282 M386 268 L391 284 L406 279" fill="none" {...ink} />

      {/* stack of quality "books" */}
      {books.map((b) => (
        <g key={b.label}>
          <rect x={b.x + 6} y={b.y + 6} width="290" height="46" rx="8" fill="#161616" />
          <rect x={b.x} y={b.y} width="290" height="46" rx="8" fill={b.fill} {...ink} />
          <rect x={b.x + 250} y={b.y + 6} width="32" height="34" rx="4" fill="#FFFDF8" stroke="#161616" strokeWidth="2.5" />
          <path d={`M${b.x + 256} ${b.y + 16} H${b.x + 276} M${b.x + 256} ${b.y + 24} H${b.x + 276} M${b.x + 256} ${b.y + 32} H${b.x + 276}`} stroke="#161616" strokeWidth="1.5" />
          <text x={b.x + 18} y={b.y + 30} fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="19" fill={b.light ? '#FFFDF8' : '#161616'} letterSpacing="0.5">
            {b.label}
          </text>
        </g>
      ))}

      {/* sparkle + motion marks */}
      <path d="M150 300 l8 -22 l8 22 l22 8 l-22 8 l-8 22 l-8 -22 l-22 -8 z" fill="#FFD43B" {...ink} strokeWidth={2.5} className="animate-float-medium" />
      <path d="M90 420 L108 410 M86 440 L110 440 M92 460 L108 470" {...ink} />
      <path d="M596 270 l4 -12 M608 276 l10 -6" {...ink} />
    </svg>
  );
}
