import { useState } from 'react';
import { ChevronDown, CircleCheck, Clock, FolderOpen, Plus, RotateCcw, Smartphone, TriangleAlert, X } from 'lucide-react';
import type { Job } from '../lib/api';
import { formatBytes, formatDuration, formatEta, formatSpeed } from '../lib/format';

const ACTIVE = ['queued', 'downloading', 'processing'];
export const isActive = (j: Job) => ACTIVE.includes(j.status);

type Actions = {
  onCancel: (job: Job) => void;
  onDismiss: (job: Job) => void;
  onRetry: (job: Job) => void;
  onReveal: (job: Job) => void;
  onSaveToPhone: (job: Job) => void;
};

type Props = Actions & { jobs: Job[]; laptop: boolean; onClearFinished: () => void; onNewLink: () => void };

// The download queue. Same panel look as "Video found": 3px ink border, hard shadow,
// rotated sticker as the title. Downloads run one after another on the laptop.
export function DownloadsPanel({ jobs, laptop, onClearFinished, onNewLink, ...actions }: Props) {
  const active = jobs.filter(isActive).length;
  const finished = jobs.length - active;
  // newest finished download opens its report; older ones stay folded
  const newestDone = jobs.find((j) => j.status === 'done')?.id;

  return (
    <section className="animate-scale-in relative flex flex-col border-[3px] border-ink bg-cream-white shadow-neo-lg lg:max-h-[calc(100vh-230px)]" aria-label="Downloads">
      <div className="absolute -left-3 -top-4 z-10 -rotate-2 border-2 border-ink bg-yellow px-4 py-1.5 text-xs font-bold uppercase tracking-wider shadow-neo-sm">
        Downloads{active ? ` · ${active} in queue` : ''}
      </div>

      <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-6 pb-2 pt-9 md:px-7">
        {jobs.map((j) => (
          <JobCard key={j.id} job={j} laptop={laptop} openByDefault={j.id === newestDone} {...actions} />
        ))}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-ink/20 px-6 py-4 md:px-7">
        <button onClick={onNewLink} className="btn-tactile inline-flex items-center gap-2 rounded-full border-2 border-ink bg-yellow px-5 py-2.5 text-sm font-bold shadow-neo-sm">
          <Plus className="h-4 w-4" strokeWidth={3} /> Add another video
        </button>
        {finished > 0 && (
          <button onClick={onClearFinished} className="rounded-full px-3 py-2 font-mono text-xs font-bold text-ink-muted hover:bg-cream-dark hover:text-ink">
            Clear finished
          </button>
        )}
      </div>
    </section>
  );
}

function JobCard({ job, laptop, openByDefault, onCancel, onDismiss, onRetry, onReveal, onSaveToPhone }: Actions & { job: Job; laptop: boolean; openByDefault: boolean }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? openByDefault;
  const o = job.option;
  const bg = job.status === 'done' ? 'bg-card-green' : job.status === 'error' ? 'bg-coral-soft/40' : 'bg-white';

  return (
    <article className={`rounded-xl border-2 border-ink p-3 shadow-neo-sm ${bg}`}>
      {/* top row: thumbnail, title, quality, close/cancel */}
      <div className="flex gap-3">
        <div className="relative w-24 shrink-0 self-start overflow-hidden rounded-lg border-2 border-ink bg-ink">
          {job.thumbnail ? <img src={job.thumbnail} alt="" className="aspect-video w-full object-cover" referrerPolicy="no-referrer" /> : <div className="aspect-video w-full" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-bold leading-snug" title={job.title}>{job.title}</p>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            {o.label} · {o.tag}{o.size ? ` · ${formatBytes(job.filesize || o.size)}` : ''}
          </p>
        </div>
        {isActive(job) ? (
          <button onClick={() => onCancel(job)} title="Cancel" aria-label="Cancel download" className="self-start rounded-full p-1.5 hover:bg-cream-dark">
            <X className="h-4 w-4" strokeWidth={3} />
          </button>
        ) : (
          <button onClick={() => onDismiss(job)} title="Remove from list" aria-label="Remove from list" className="self-start rounded-full p-1.5 hover:bg-ink/10">
            <X className="h-4 w-4" strokeWidth={3} />
          </button>
        )}
      </div>

      {job.status === 'queued' && (
        <p className="mt-3 flex items-center gap-2 font-mono text-xs font-bold text-ink-muted">
          <Clock className="h-4 w-4" strokeWidth={2.5} />
          {job.position === 1 ? 'Up next' : `Waiting · #${job.position} in line`}
        </p>
      )}

      {(job.status === 'downloading' || job.status === 'processing') && <Progress job={job} />}

      {job.status === 'error' && (
        <div className="mt-3">
          <p className="flex items-center gap-2 text-sm font-bold"><TriangleAlert className="h-4 w-4" strokeWidth={2.5} /> Download failed</p>
          <p className="mt-1 break-words text-xs text-ink-soft">{job.error}</p>
          <button onClick={() => onRetry(job)} className="btn-tactile mt-2 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-1.5 text-xs font-bold shadow-neo-sm">
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.5} /> Try again
          </button>
        </div>
      )}

      {job.status === 'done' && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto inline-flex items-center gap-1.5 font-display text-sm font-bold">
              <CircleCheck className="h-4 w-4 text-green" strokeWidth={2.5} /> Saved
            </span>
            {laptop && job.saved_to ? (
              <button onClick={() => onReveal(job)} className="btn-tactile inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-yellow px-3 py-1 text-xs font-bold shadow-neo-sm">
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={2.5} /> Show in folder
              </button>
            ) : (
              <button onClick={() => onSaveToPhone(job)} className="btn-tactile inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-yellow px-3 py-1 text-xs font-bold shadow-neo-sm">
                <Smartphone className="h-3.5 w-3.5" strokeWidth={2.5} /> Save again
              </button>
            )}
            <button onClick={() => setOpen(!expanded)} aria-expanded={expanded} className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-xs font-bold hover:bg-ink/10">
              Details <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} strokeWidth={3} />
            </button>
          </div>
          {expanded && <Report job={job} />}
        </div>
      )}
    </article>
  );
}

function Progress({ job }: { job: Job }) {
  const indeterminate = job.status === 'processing';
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

/** The line-by-line report of a finished download. */
function Report({ job }: { job: Job }) {
  const o = job.option;
  const rows: [string, string][] = [
    ['File', job.filename ?? ''],
    ['Quality', `${o.label} · ${o.tag}`],
    ['Format', o.kind === 'video' ? `${o.ext.toUpperCase()} · ${o.detail}` : o.detail],
    ['Size', formatBytes(job.filesize)],
    ...(job.duration ? [['Length', formatDuration(job.duration)] as [string, string]] : []),
    ['Saved in', job.saved_to ?? 'Phone › Downloads'],
    ['Took', formatTook(job.elapsed)],
  ];
  return (
    <dl className="animate-scale-in mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t-2 border-dashed border-ink/20 pt-3 text-sm">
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
