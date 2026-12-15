import { Film, FolderOpen, Headphones, ShieldCheck } from 'lucide-react';

// Four pastel cards along the bottom, exactly like the reference landing.png:
// cream / blue / pink / green, no border, 18px radius, outlined icon, bold title, short text.
const CARDS = [
  { icon: Film, title: 'Up to 4K', text: 'Every resolution the video has, with its real size.', bg: 'bg-card-cream' },
  { icon: Headphones, title: 'Audio included', text: 'Best video + best audio, merged into one MP4 by ffmpeg.', bg: 'bg-card-blue' },
  { icon: FolderOpen, title: 'You pick the folder', text: 'A normal Save window lets you choose where it goes.', bg: 'bg-card-pink' },
  { icon: ShieldCheck, title: 'Private & local', text: 'Runs on your PC. No accounts, no ads, no uploads.', bg: 'bg-card-green' },
];

export function FeatureCards() {
  return (
    <section id="formats" className="relative z-10 mx-auto grid max-w-[1600px] gap-5 px-6 pb-16 sm:grid-cols-2 md:px-12 lg:grid-cols-4 lg:px-16">
      {CARDS.map(({ icon: Icon, title, text, bg }) => (
        <article key={title} className={`${bg} min-h-[170px] rounded-[18px] p-6`}>
          <Icon className="h-9 w-9" strokeWidth={2} aria-hidden="true" />
          <h3 className="mt-4 text-lg">{title}</h3>
          <p className="mt-1 text-sm text-ink-soft">{text}</p>
        </article>
      ))}
    </section>
  );
}

export function StickyNote() {
  return (
    <div
      className="pointer-events-none absolute bottom-24 right-4 z-20 hidden w-[118px] -rotate-3 bg-[#FFE36A] px-3 pb-3 pt-4 text-center font-display text-[0.9rem] font-bold uppercase leading-tight shadow-[3px_4px_0_rgba(22,22,22,0.12)] xl:block"
      aria-hidden="true"
    >
      Good videos deserve good quality.
      <svg className="mx-auto mt-2" width="26" height="26" viewBox="0 0 26 26" fill="none">
        <circle cx="13" cy="13" r="11" stroke="#161616" strokeWidth="2" />
        <circle cx="9.5" cy="10.5" r="1.3" fill="#161616" />
        <circle cx="16.5" cy="10.5" r="1.3" fill="#161616" />
        <path d="M8.5 15.5c2.5 2.6 6.5 2.6 9 0" stroke="#161616" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}
