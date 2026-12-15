// Purely decorative shapes, same language as the MATH × AI landing page:
// cropped circles at the edges, a hand-placed dot cluster, a tilted lavender card,
// yellow doodle strokes. Never interactive, never affects layout.
export function Decorations() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      {/* left dot cluster */}
      <div className="absolute left-3 top-40 hidden md:grid gap-3">
        {[0, -2, 9, 0, -3, 4].map((x, i) => (
          <span key={i} className="block h-[5px] w-[5px] rounded-full bg-ink" style={{ transform: `translateX(${x}px)` }} />
        ))}
      </div>

      {/* tilted lavender card entering from the left */}
      <div className="absolute -left-10 top-[300px] hidden md:block h-[85px] w-[75px] rotate-[25deg] rounded-[10px] border-[3px] border-ink bg-[#C9BAFF]" />

      {/* yellow circle, top-right */}
      <div className="absolute -right-11 top-24 h-[108px] w-[108px] rounded-full border-[3px] border-ink bg-yellow animate-float-slow" />

      {/* blue circle, lower-right */}
      <div className="absolute -right-14 bottom-[360px] hidden lg:block h-[125px] w-[125px] rounded-full border-[3px] border-ink bg-[#62A9FF]" />

      {/* violet circle, bottom-left */}
      <div className="absolute -bottom-16 -left-20 h-[150px] w-[150px] rounded-full bg-violet" />
    </div>
  );
}

/** Three short yellow strokes, placed next to the headline like in the reference. */
export function YellowSpark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} width="56" height="64" viewBox="0 0 56 64" fill="none" aria-hidden="true">
      <path d="M10 26 L30 4" stroke="#FFD43B" strokeWidth="7" strokeLinecap="round" />
      <path d="M18 38 L50 28" stroke="#FFD43B" strokeWidth="7" strokeLinecap="round" />
      <path d="M18 50 L44 58" stroke="#FFD43B" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
