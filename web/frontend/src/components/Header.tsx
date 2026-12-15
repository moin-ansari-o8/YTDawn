import type { ReactNode } from 'react';

export function Header({ right }: { right?: ReactNode }) {
  return (
    <header className="relative z-40 mx-auto flex w-full lg:absolute lg:inset-x-0 lg:top-0 max-w-[1600px] items-center justify-between px-6 py-6 md:px-12 lg:px-16">
      {/* Logo — same structure as MATH × AI: yellow icon + wordmark + mono subtitle */}
      <a href="/" className="flex flex-col" aria-label="YT × DAWN home">
        <span className="flex items-center gap-2">
          <svg className="h-7 w-7 md:h-8 md:w-8" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="28" height="28" rx="6" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" />
            <path d="M12.5 10.5 L22 16 L12.5 21.5 Z" fill="#161616" stroke="#161616" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <span className="font-display text-2xl font-bold leading-none tracking-tight md:text-3xl">
            YT <span className="text-ink-soft">×</span> DAWN
          </span>
        </span>
        <span className="mt-1 hidden font-mono text-[10px] font-bold uppercase tracking-widest text-ink-muted sm:block md:text-xs">
          Paste. Pick. Download.
        </span>
      </a>
      {right}
    </header>
  );
}
