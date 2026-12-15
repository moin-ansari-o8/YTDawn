import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, ClipboardPaste, Link2, Loader2 } from 'lucide-react';
import { api, type Health, type Job, type VideoInfo } from './lib/api';
import { safeFileName } from './lib/format';
import { browserDownload } from './lib/download';
import { Header } from './components/Header';
import { Decorations, YellowSpark } from './components/Decorations';
import { HeroIllustration } from './components/HeroIllustration';
import { ResultPanel, ResultSkeleton, type Adding } from './components/ResultPanel';
import { HistoryPanel, QueuePanel, isActive } from './components/DownloadsPanel';
import { loadHistory, mergeHistory, removeFromHistory, type HistoryItem } from './lib/history';
import { FloatingNotes, StickyNote } from './components/FeatureCards';
import { PhoneAccess } from './components/PhoneAccess';
import { PanelTabs, type View } from './components/PanelTabs';
import { MenuButton } from './components/MenuButton';

const FAST_POLL_MS = 700;   // while something is downloading
const SLOW_POLL_MS = 4000;  // idle: still notice downloads added from another tab or the phone
const HANDED_KEY = 'ytdawn_handed_to_phone';

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [url, setUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [selected, setSelected] = useState('');
  const [adding, setAdding] = useState<Adding>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>(loadHistory);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [view, setView] = useState<View>('video');
  const inputRef = useRef<HTMLInputElement>(null);
  const laptop = health?.laptop ?? true;
  const canReorder = !!health?.features?.includes('queue-order');

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  // ---- the queue lives on the server (survives refresh / new tabs); history also in this browser
  const refreshJobs = useCallback(async () => {
    try {
      const list = await api.jobs();
      setJobs(list);
      setHistory((h) => mergeHistory(h, list));
      setJobsError(null);
    } catch (err) {
      setJobsError((err as Error).message);
    }
  }, []);

  const active = jobs.filter(isActive);
  const anyActive = active.length > 0;
  useEffect(() => {
    refreshJobs();
    const t = setInterval(refreshJobs, anyActive ? FAST_POLL_MS : SLOW_POLL_MS);
    return () => clearInterval(t);
  }, [anyActive, refreshJobs]);

  // the queue just emptied while you were looking at it: show the history (with the report)
  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current && !anyActive) setView((v) => (v === 'queue' ? 'history' : v));
    wasActive.current = anyActive;
  }, [anyActive]);

  // Phone: when a download finishes, hand it to the phone browser once (goes to Downloads).
  useEffect(() => {
    if (laptop) return;
    const handed = new Set<string>(JSON.parse(localStorage.getItem(HANDED_KEY) || '[]'));
    for (const j of jobs) {
      if (j.status === 'done' && !handed.has(j.id)) {
        handed.add(j.id);
        saveToPhone(j);
      }
    }
    localStorage.setItem(HANDED_KEY, JSON.stringify([...handed].slice(-50)));
  }, [jobs, laptop]);

  async function findQualities(e?: FormEvent) {
    e?.preventDefault();
    const link = url.trim();
    if (!link) {
      inputRef.current?.focus();
      return;
    }
    setFetching(true);
    setView('video');
    setFetchError(null);
    setAddError(null);
    setInfo(null);
    try {
      const data = await api.info(link);
      setInfo(data);
      setSelected(data.options[0]?.id ?? '');
    } catch (err) {
      setFetchError((err as Error).message);
    } finally {
      setFetching(false);
    }
  }

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text.trim());
    } catch {
      inputRef.current?.focus(); // permission denied: let the user press Ctrl+V
    }
  }

  function newLink() {
    setInfo(null);
    setUrl('');
    setFetchError(null);
    setAddError(null);
    inputRef.current?.focus();
  }

  /** Adds the chosen quality to the queue, then clears the form for the next link. */
  async function download() {
    if (!info) return;
    const option = info.options.find((o) => o.id === selected);
    if (!option) return;
    setAddError(null);
    try {
      // Laptop: Windows folder picker first (the file is written straight into that folder).
      let folder: string | null = null;
      if (laptop) {
        setAdding('picking');
        folder = (await api.pickFolder()).folder;
        if (!folder) return; // closed the folder window
      }
      setAdding('creating');
      await api.createJob(info.url, option.id, folder);
      await refreshJobs();
      newLink();           // the video is queued: clear it so the next link can be pasted
      setView('queue');
    } catch (err) {
      setAddError((err as Error).message);
    } finally {
      setAdding(null);
    }
  }

  async function reorder(ids: string[]) {
    // show the new order at once, then tell the server
    const pos = new Map(ids.map((id, i) => [id, i + 1]));
    setJobs((list) => list.map((j) => (pos.has(j.id) ? { ...j, position: pos.get(j.id)! } : j)));
    try {
      await api.queueOrder(ids);
    } catch (err) {
      setJobsError((err as Error).message);
    }
    refreshJobs();
  }

  async function cancel(job: Job) {
    setJobs((list) => list.filter((j) => j.id !== job.id));
    setHistory((h) => mergeHistory(h, [{ ...job, status: 'cancelled' }]));
    await api.deleteJob(job.id).catch(() => undefined);
    refreshJobs();
  }

  async function retry(item: HistoryItem) {
    try {
      await api.createJob(item.url, item.option.id, item.folder);
      setHistory((h) => removeFromHistory(h, [item.id]));
      await api.deleteJob(item.id).catch(() => undefined);
      setView('queue');
    } catch (err) {
      setJobsError((err as Error).message);
    }
    refreshJobs();
  }

  async function removeItems(items: HistoryItem[]) {
    const ids = items.filter((i) => !isActive(i)).map((i) => i.id);
    setHistory((h) => removeFromHistory(h, ids));
    // the server forgets them too; it never deletes a saved file
    await Promise.all(ids.map((id) => api.deleteJob(id).catch(() => undefined)));
  }

  function reveal(item: HistoryItem) {
    api.reveal(item.id).catch((err: Error) => setJobsError(err.message));
  }

  function saveToPhone(job: { id: string; filename: string | null; title: string; option: { ext: string } }) {
    browserDownload(api.fileUrl(job.id), job.filename || `${safeFileName(job.title)}.${job.option.ext}`);
  }

  // ---- which panel is on screen. A tab that has nothing to show falls back to the next one.
  const available: Record<View, boolean> = { video: !!info, queue: anyActive, history: history.length > 0 };
  const shown: View | null = available[view]
    ? view
    : available.video ? 'video'
    : available.queue ? 'queue'
    : view === 'history' && available.history ? 'history'
    : null;
  const tabs = (
    <PanelTabs view={shown ?? 'video'} onChange={setView} hasVideo={!!info} active={active.length} history={history.length} />
  );
  const openHistory = () => setView('history');

  return (
    <div id="top" className="relative min-h-screen overflow-hidden bg-paper lg:h-screen">
      <Decorations />
      <FloatingNotes />
      <StickyNote />
      <Header
        right={
          <div className="flex items-center gap-3">
            <MenuButton active={active.length} history={history.length} onOpen={openHistory} onQueue={() => setView('queue')} />
            {health?.laptop ? <PhoneAccess /> : null}
          </div>
        }
      />

      <main className="relative z-10 lg:h-full">
        <section className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-12 px-6 py-8 md:px-12 lg:h-full lg:flex-row lg:items-center lg:px-16 lg:py-0">
          {/* LEFT: words + link form (≈48%) */}
          <div className="animate-slide-up flex w-full flex-col items-start lg:w-[48%]">
            <h1 className="hero-text relative mb-10">
              Any video.
              <br />
              <span className="relative mt-2 inline-block">
                Your quality.
                <span className="absolute bottom-2 left-0 -z-10 h-8 w-full -rotate-1 rounded-sm bg-violet-soft/60 md:bottom-4 md:h-12" aria-hidden="true" />
              </span>
              <YellowSpark className="absolute -right-4 top-0 hidden md:block" />
            </h1>


            <form onSubmit={findQualities} className="mb-3 w-full max-w-[620px]">
              <label htmlFor="url" className="sr-only">YouTube link</label>
              <div className="flex w-full items-center gap-2 rounded-full border-2 border-ink bg-white p-1.5 pl-5 shadow-neo-md focus-within:shadow-neo-lg">
                <Link2 className="h-5 w-5 shrink-0 text-ink-muted" strokeWidth={2.5} aria-hidden="true" />
                <input
                  id="url"
                  ref={inputRef}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://www.youtube.com/watch?v=…"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none focus-visible:outline-none placeholder:text-ink-muted/70"
                />
                <button
                  type="button"
                  onClick={pasteFromClipboard}
                  className="hidden shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-bold hover:bg-cream-dark sm:flex"
                >
                  <ClipboardPaste className="h-4 w-4" strokeWidth={2.5} /> Paste
                </button>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  disabled={fetching}
                  className="btn-tactile flex items-center gap-2 rounded-full border-2 border-ink bg-yellow px-8 py-4 text-lg font-bold shadow-neo-sm disabled:cursor-wait disabled:opacity-70"
                >
                  {fetching ? <Loader2 className="h-5 w-5 animate-spin" strokeWidth={3} /> : null}
                  {fetching ? 'Finding qualities…' : 'Find qualities'}
                  {!fetching && <ArrowRight className="h-5 w-5" strokeWidth={3} />}
                </button>
                {info && (
                  <button
                    type="button"
                    onClick={newLink}
                    className="btn-tactile rounded-full border-2 border-ink bg-white px-8 py-4 text-lg font-bold shadow-neo-sm"
                  >
                    New link
                  </button>
                )}
              </div>
            </form>
            {health && !health.ffmpeg && (
              <p role="alert" className="mt-2 max-w-[620px] rounded-xl border-2 border-ink bg-coral-soft/40 px-4 py-3 text-sm font-medium">
                ffmpeg was not found, so video and audio can't be merged. Install ffmpeg and restart YTDawn.
              </p>
            )}
            {fetchError && (
              <p role="alert" className="mt-2 max-w-[620px] rounded-xl border-2 border-ink bg-coral-soft/40 px-4 py-3 text-sm font-medium">
                {fetchError}
              </p>
            )}

          </div>

          {/* RIGHT: illustration, or the result panel once a link is read (≈50%) */}
          <div className="w-full lg:mt-10 lg:w-[50%]">
            {fetching ? (
              <ResultSkeleton />
            ) : shown === 'video' && info ? (
              <ResultPanel
                info={info}
                selected={selected}
                onSelect={setSelected}
                adding={adding}
                addError={addError}
                onDownload={download}
                laptop={laptop}
                queued={active.length}
                tabs={tabs}
              />
            ) : shown === 'queue' ? (
              <QueuePanel
                jobs={active}
                tabs={tabs}
                canReorder={canReorder}
                onReorder={reorder}
                onCancel={cancel}
                onNewLink={info ? () => setView('video') : newLink}
                newLinkLabel={info ? 'Back to the video found' : 'Add another video'}
              />
            ) : shown === 'history' ? (
              <HistoryPanel
                items={history}
                tabs={tabs}
                laptop={laptop}
                onRemove={(i) => removeItems([i])}
                onClear={() => removeItems(history)}
                onRetry={retry}
                onReveal={reveal}
                onSaveToPhone={saveToPhone}
              />
            ) : (
              <div className="animate-scale-in mx-auto h-[380px] max-w-[680px] md:h-[540px]">
                <HeroIllustration />
              </div>
            )}
            {jobsError && (
              <p role="alert" className="mt-4 rounded-xl border-2 border-ink bg-coral-soft/40 px-4 py-3 text-sm font-medium">{jobsError}</p>
            )}
          </div>
        </section>

      </main>
    </div>
  );
}
