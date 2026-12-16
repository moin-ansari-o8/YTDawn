import { useState, type DragEvent } from 'react';
import {
  ArrowDown, ArrowUp, Ban, ChevronDown, CircleCheck, Clock, FolderOpen, GripVertical, Loader2, Plus, RotateCcw,
  Smartphone, Trash2, TriangleAlert, X,
} from 'lucide-react';
import type { Job } from '../lib/api';
import type { HistoryItem, HistoryStatus } from '../lib/history';
import { formatBytes, formatDuration, formatEta, formatSpeed } from '../lib/format';

const ACTIVE = ['queued', 'downloading', 'processing'];
export const isActive = (j: { status: string }) => ACTIVE.includes(j.status);
export const isRunning = (j: { status: string }) => j.status === 'downloading' || j.status === 'processing';

const PANEL = 'animate-scale-in relative flex flex-col border-[3px] border-ink bg-cream-white shadow-neo-lg lg:max-h-[calc(100vh-230px)]';

// =============================================================== QUEUE
type QueueProps = {
  jobs: Job[];                       // active jobs only
  tabs: React.ReactNode;
  canReorder: boolean;
  onReorder: (ids: string[]) => void;
  onCancel: (job: Job) => void;
  onNewLink: () => void;
  newLinkLabel: string;
};

/** Downloading on top, then the waiting line 1, 2, 3… (drag to change the order). */
export function QueuePanel({ jobs, tabs, canReorder, onReorder, onCancel, onNewLink, newLinkLabel }: QueueProps) {
  const running = jobs.filter(isRunning);
  const waiting = jobs.filter((j) => j.status === 'queued').sort((a, b) => a.position - b.position);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  function move(ids: string[], from: number, to: number) {
    const next = [...ids];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onReorder(next);
  }

  function drop(e: DragEvent, targetId: string) {
    e.preventDefault();
    const ids = waiting.map((j) => j.id);
    if (dragId && dragId !== targetId) move(ids, ids.indexOf(dragId), ids.indexOf(targetId));
    setDragId(null);
    setOverId(null);
  }

  return (
    <section className={PANEL} aria-label="Download queue">
      {tabs}
      <div className="panel-scroll mr-1 flex min-h-0 flex-col gap-4 overflow-y-auto overflow-x-hidden pb-3 pl-6 pr-4 pt-9 md:pl-7 md:pr-5">
        {running.map((j) => (
          <div key={j.id}>
            <SectionLabel>Downloading now</SectionLabel>
            <article className="rounded-xl border-2 border-ink bg-white p-3 shadow-neo-sm">
              <CardHead job={j} onClose={() => onCancel(j)} closeLabel="Cancel download" />
              <Progress job={j} />
            </article>
          </div>
        ))}

        {waiting.length > 0 && (
          <div>
            <SectionLabel>
              Up next · {waiting.length}
              {canReorder && waiting.length > 1 && <span className="ml-2 normal-case tracking-normal text-ink-muted/80">drag to change the order</span>}
            </SectionLabel>
            <ol className="grid min-w-0 grid-cols-1 gap-2">
              {waiting.map((j, i) => (
                <li
                  key={j.id}
                  draggable={canReorder}
                  onDragStart={(e) => { setDragId(j.id); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverId(j.id); } }}
                  onDragLeave={() => setOverId((o) => (o === j.id ? null : o))}
                  onDrop={(e) => drop(e, j.id)}
                  onDragEnd={() => { setDragId(null); setOverId(null); }}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border-2 border-ink bg-white p-2 pr-3 shadow-neo-sm transition ${
                    dragId === j.id ? 'opacity-40' : ''
                  } ${overId === j.id && dragId !== j.id ? 'bg-yellow-soft ring-2 ring-ink ring-offset-2 ring-offset-cream-white' : ''} ${canReorder ? 'cursor-grab active:cursor-grabbing' : ''}`}
                >
                  {canReorder && <GripVertical className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />}
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-yellow font-mono text-xs font-bold">{i + 1}</span>
                  <Thumb src={j.thumbnail} className="w-16" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold" title={j.title}>{j.title}</p>
                    <p className="font-mono text-xs text-ink-muted">
                      {j.option.label} · {j.option.tag}{j.option.size ? ` · ${formatBytes(j.option.size)}` : ''}
                    </p>
                  </div>
                  {canReorder && (
                    <div className="flex shrink-0 flex-col">
                      <button disabled={i === 0} onClick={() => move(waiting.map((w) => w.id), i, i - 1)} aria-label="Move up" title="Move up" className="rounded p-0.5 hover:bg-cream-dark disabled:opacity-25">
                        <ArrowUp className="h-3.5 w-3.5" strokeWidth={3} />
                      </button>
                      <button disabled={i === waiting.length - 1} onClick={() => move(waiting.map((w) => w.id), i, i + 1)} aria-label="Move down" title="Move down" className="rounded p-0.5 hover:bg-cream-dark disabled:opacity-25">
                        <ArrowDown className="h-3.5 w-3.5" strokeWidth={3} />
                      </button>
                    </div>
                  )}
                  <button onClick={() => onCancel(j)} title="Remove from queue" aria-label="Remove from queue" className="shrink-0 rounded-full p-1.5 hover:bg-cream-dark">
                    <X className="h-4 w-4" strokeWidth={3} />
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <Footer>
        <button onClick={onNewLink} className="btn-tactile inline-flex items-center gap-2 rounded-full border-2 border-ink bg-yellow px-5 py-2.5 text-sm font-bold shadow-neo-sm">
          <Plus className="h-4 w-4" strokeWidth={3} /> {newLinkLabel}
        </button>
      </Footer>
    </section>
  );
}

// =============================================================== HISTORY
type HistoryProps = {
  items: HistoryItem[];
  tabs: React.ReactNode;
  laptop: boolean;
  onRemove: (item: HistoryItem) => void;
  onClear: () => void;
  onRetry: (item: HistoryItem) => void;
  onReveal: (item: HistoryItem) => void;
  onSaveToPhone: (item: HistoryItem) => void;
};

/** Everything downloaded from this browser, newest first, with a tick per status. */
export function HistoryPanel({ items: all, tabs, laptop, onRemove, onClear, onRetry, onReveal, onSaveToPhone }: HistoryProps) {
  // downloading first, then the waiting line in order, then everything finished (newest first)
  const rank = (h: HistoryItem) => (isRunning(h) ? 0 : h.status === 'queued' ? 1 : 2);
  const items = [...all].sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.position - b.position : b.created - a.created));
  // the newest finished download starts open, so its report is right there
  const [openId, setOpenId] = useState<string | null>(() => items.find((i) => i.status === 'done')?.id ?? null);
  const done = items.filter((i) => i.status === 'done').length;

  return (
    <section className={PANEL} aria-label="Download history">
      {tabs}
      <div className="panel-scroll mr-1 flex min-h-0 flex-col overflow-y-auto overflow-x-hidden pb-3 pl-6 pr-4 pt-9 md:pl-7 md:pr-5">
        <SectionLabel>{items.length} downloads · {done} saved</SectionLabel>
        {items.length === 0 && <p className="py-6 text-center text-sm text-ink-muted">Nothing downloaded yet.</p>}
        <ul className="divide-y-2 divide-dashed divide-ink/15 rounded-xl border-2 border-ink bg-white shadow-neo-sm">
          {items.map((h) => {
            const open = openId === h.id;
            return (
              <li key={h.id} className="p-2.5">
                <div className="flex items-center gap-3">
                  <StatusTick status={h.status} />
                  <button
                    onClick={() => setOpenId(open ? null : h.id)}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left hover:bg-cream"
                  >
                    <Thumb src={h.thumbnail} className="w-14" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold" title={h.title}>{h.title}</span>
                      <span className="block font-mono text-xs text-ink-muted">
                        {h.option.label} · {statusText(h)} · {when(h.created)}
                      </span>
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={3} />
                  </button>
                </div>
                {open && (
                  <div className="ml-9 mt-2">
                    {h.status === 'done' && <Report item={h} />}
                    {h.status === 'error' && <p className="break-words text-xs text-ink-soft">{h.error}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {h.status === 'done' && laptop && h.saved_to && (
                        <SmallBtn onClick={() => onReveal(h)} yellow><FolderOpen className="h-3.5 w-3.5" strokeWidth={2.5} /> Show in folder</SmallBtn>
                      )}
                      {h.status === 'done' && !laptop && (
                        <SmallBtn onClick={() => onSaveToPhone(h)} yellow><Smartphone className="h-3.5 w-3.5" strokeWidth={2.5} /> Save again</SmallBtn>
                      )}
                      {(h.status === 'error' || h.status === 'stopped' || h.status === 'cancelled') && (
                        <SmallBtn onClick={() => onRetry(h)} yellow><RotateCcw className="h-3.5 w-3.5" strokeWidth={2.5} /> Download again</SmallBtn>
                      )}
                      {!isActive(h) && (
                        <SmallBtn onClick={() => onRemove(h)}><Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} /> Remove from history</SmallBtn>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {items.some((i) => !isActive(i)) && (
        <Footer>
          <p className="text-xs text-ink-muted">Removing from history never deletes your files.</p>
          <button onClick={onClear} className="rounded-full px-3 py-2 font-mono text-xs font-bold text-ink-muted hover:bg-cream-dark hover:text-ink">
            Clear history
          </button>
        </Footer>
      )}
    </section>
  );
}

// =============================================================== pieces
function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-ink-muted">{children}</p>;
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-ink/20 px-6 py-4 md:px-7">{children}</div>;
}

function SmallBtn({ onClick, yellow, children }: { onClick: () => void; yellow?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`btn-tactile inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1 text-xs font-bold shadow-neo-sm ${yellow ? 'bg-yellow' : 'bg-white'}`}>
      {children}
    </button>
  );
}

function Thumb({ src, className }: { src: string | null; className: string }) {
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-md border-2 border-ink bg-ink ${className}`}>
      {src ? <img src={src} alt="" className="aspect-video w-full object-cover" referrerPolicy="no-referrer" draggable={false} /> : <span className="block aspect-video w-full" />}
    </span>
  );
}

function CardHead({ job, onClose, closeLabel }: { job: Job; onClose: () => void; closeLabel: string }) {
  const o = job.option;
  return (
    <div className="flex gap-3">
      <Thumb src={job.thumbnail} className="w-24 self-start" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-bold leading-snug" title={job.title}>{job.title}</p>
        <p className="mt-1 font-mono text-xs text-ink-muted">{o.label} · {o.tag}{o.size ? ` · ${formatBytes(job.total || o.size)}` : ''}</p>
      </div>
      <button onClick={onClose} title={closeLabel} aria-label={closeLabel} className="self-start rounded-full p-1.5 hover:bg-cream-dark">
        <X className="h-4 w-4" strokeWidth={3} />
      </button>
    </div>
  );
}

function Progress({ job }: { job: Job }) {
  const indeterminate = job.status === 'processing' || !job.total;
  const stats = [job.total ? `${formatBytes(job.downloaded)} / ${formatBytes(job.total)}` : '', formatSpeed(job.speed), formatEta(job.eta)].filter(Boolean).join(' · ');
  return (
    <div className="mt-3" role="status" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-bold">{job.stage}…</p>
        {!indeterminate && <p className="font-mono text-lg font-bold">{Math.floor(job.percent)}%</p>}
      </div>
      <div className="mt-1.5 h-4 overflow-hidden rounded-full border-2 border-ink bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(job.percent)}>
        <div className="progress-stripes h-full border-r-2 border-ink bg-violet-soft transition-[width] duration-300" style={{ width: `${indeterminate ? 100 : Math.max(job.percent, 3)}%` }} />
      </div>
      {stats && <p className="mt-1.5 font-mono text-xs text-ink-muted">{stats}</p>}
    </div>
  );
}

function StatusTick({ status }: { status: HistoryStatus }) {
  const base = 'grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink';
  switch (status) {
    case 'done':
      return <span className={`${base} bg-green text-white`} title="Downloaded"><CircleCheck className="h-4 w-4" strokeWidth={3} /></span>;
    case 'downloading':
    case 'processing':
      return <span className={`${base} bg-violet-soft`} title="Downloading"><Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={3} /></span>;
    case 'queued':
      return <span className={`${base} bg-yellow`} title="Waiting in queue"><Clock className="h-3.5 w-3.5" strokeWidth={3} /></span>;
    case 'error':
      return <span className={`${base} bg-coral-soft`} title="Failed"><TriangleAlert className="h-3.5 w-3.5" strokeWidth={3} /></span>;
    default:
      return <span className={`${base} bg-cream-dark`} title="Stopped"><Ban className="h-3.5 w-3.5" strokeWidth={3} /></span>;
  }
}

function statusText(h: HistoryItem): string {
  switch (h.status) {
    case 'done': return `Saved${h.filesize ? ' · ' + formatBytes(h.filesize) : ''}`;
    case 'downloading': return `Downloading ${Math.floor(h.percent)}%`;
    case 'processing': return 'Merging';
    case 'queued': return h.position ? `Waiting #${h.position}` : 'Waiting';
    case 'error': return 'Failed';
    case 'cancelled': return 'Cancelled';
    default: return 'Stopped';
  }
}

function when(createdSec: number): string {
  const d = new Date(createdSec * 1000);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** The line-by-line report of a finished download. */
function Report({ item }: { item: HistoryItem }) {
  const o = item.option;
  const rows: [string, string][] = [
    ['File', item.filename ?? ''],
    ['Quality', `${o.label} · ${o.tag}`],
    ['Format', o.kind === 'video' ? `${o.ext.toUpperCase()} · ${o.detail}` : o.detail],
    ['Size', formatBytes(item.filesize)],
    ...(item.duration ? [['Length', formatDuration(item.duration)] as [string, string]] : []),
    ['Saved in', item.saved_to ?? 'Phone › Downloads'],
    ['Took', formatTook(item.elapsed)],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border-2 border-ink/10 bg-card-green px-3 py-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-mono text-xs font-bold uppercase tracking-wider text-ink-muted">{k}</dt>
          <dd className="min-w-0 break-words font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatTook(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), r = sec % 60;
  return h ? `${h}h ${m}m` : `${m}m ${r}s`;
}
