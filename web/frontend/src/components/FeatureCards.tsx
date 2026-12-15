// Floating sticky notes (desktop only). Pure decoration: they never block clicks and
// never affect layout. Positions sit in the empty space below the left column and
// along the top, so they don't cover the title, the link box or the result panel.

type Note = { text: string; bg: string; rotate: number; pos: string; delay: string };

const NOTES: Note[] = [
  { text: 'Up to 4K', bg: '#FFE36A', rotate: -5, pos: 'left-[6%] bottom-[7%]', delay: '0s' },
  { text: 'Audio included', bg: '#F9C6DA', rotate: 3, pos: 'left-[19%] bottom-[12%]', delay: '-1.5s' },
  { text: 'You pick the folder', bg: '#CFE0FF', rotate: -2, pos: 'left-[33%] bottom-[6%]', delay: '-3s' },
  { text: 'Private & local', bg: '#CFEFD9', rotate: 4, pos: 'left-[34%] top-[6%]', delay: '-4.5s' },
];

export function FloatingNotes() {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 hidden select-none lg:block" aria-hidden="true">
      {NOTES.map((n) => (
        <div key={n.text} className={`absolute ${n.pos}`} style={{ transform: `rotate(${n.rotate}deg)` }}>
          <div className="animate-float-slow" style={{ animationDelay: n.delay }}>
            <Sticky bg={n.bg}>{n.text}</Sticky>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The "good videos" note: the original small square note, pinned top-right and floating. */
export function StickyNote() {
  return (
    <div className="pointer-events-none absolute right-[176px] top-6 z-30 hidden -rotate-3 select-none xl:block" aria-hidden="true">
      <div className="animate-float-slow" style={{ animationDelay: '-2s' }}>
        <div className="relative w-[118px] bg-[#FFE36A] px-3 pb-3 pt-4 text-center font-display text-[0.9rem] font-bold uppercase leading-tight text-ink shadow-[3px_4px_0_rgba(22,22,22,0.12)]">
          <span className="absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 bg-white/60 shadow-[0_1px_0_rgba(22,22,22,0.08)]" />
          Good videos deserve good quality.
          <svg className="mx-auto mt-2" width="26" height="26" viewBox="0 0 26 26" fill="none">
            <circle cx="13" cy="13" r="11" stroke="#161616" strokeWidth="2" />
            <circle cx="9.5" cy="10.5" r="1.3" fill="#161616" />
            <circle cx="16.5" cy="10.5" r="1.3" fill="#161616" />
            <path d="M8.5 15.5c2.5 2.6 6.5 2.6 9 0" stroke="#161616" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}

function Sticky({ bg, children }: { bg: string; children: React.ReactNode }) {
  return (
    <div
      className={`relative px-4 pb-3 pt-4 font-display text-sm font-bold uppercase leading-tight tracking-wide text-ink shadow-[3px_4px_0_rgba(22,22,22,0.14)] whitespace-nowrap`}
      style={{ background: bg }}
    >
      {/* strip of tape */}
      <span className="absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 bg-white/60 shadow-[0_1px_0_rgba(22,22,22,0.08)]" />
      {children}
    </div>
  );
}
