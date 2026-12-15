import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, ClipboardPaste, Link2, Loader2 } from 'lucide-react';
import { api, type Health, type VideoInfo } from './lib/api';
import { safeFileName } from './lib/format';
import { askWhereToSave, saveToTarget } from './lib/saveFile';
import { Header } from './components/Header';
import { Decorations, YellowSpark } from './components/Decorations';
import { HeroIllustration } from './components/HeroIllustration';
import { ResultPanel, ResultSkeleton } from './components/ResultPanel';
import { FeatureCards, StickyNote } from './components/FeatureCards';
import type { Phase } from './components/DownloadStatus';

const POLL_MS = 500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [url, setUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [selected, setSelected] = useState('');
  const [phase, setPhase] = useState<Phase | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const jobIdRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  async function findQualities(e?: FormEvent) {
    e?.preventDefault();
    const link = url.trim();
    if (!link) {
      inputRef.current?.focus();
      return;
    }
    setFetching(true);
    setFetchError(null);
    setInfo(null);
    setPhase(null);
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

  async function download() {
    if (!info) return;
    const option = info.options.find((o) => o.id === selected);
    if (!option) return;

    // 1) Native Save window FIRST — must run inside the click, before any other await.
    let target;
    try {
      target = await askWhereToSave(safeFileName(info.title), option.ext);
    } catch (err) {
      setPhase({ name: 'error', message: (err as Error).message });
      return;
    }
    if (!target) return; // user pressed Cancel in the Save window

    cancelledRef.current = false;
    try {
      // 2) Server downloads + merges into a temp folder.
      let job = await api.createJob(info.url, option.id);
      jobIdRef.current = job.id;
      setPhase({ name: 'running', job });
      while (job.status === 'queued' || job.status === 'downloading' || job.status === 'processing') {
        await sleep(POLL_MS);
        if (cancelledRef.current) return;
        job = await api.job(job.id);
        setPhase({ name: 'running', job });
      }
      if (job.status === 'cancelled') return;
      if (job.status === 'error') throw new Error(job.error || 'yt-dlp could not download this quality.');

      // 3) Stream the finished file into the folder the user picked.
      const fileName = `${safeFileName(info.title)}.${option.ext}`;
      setPhase({ name: 'saving', written: 0, total: job.filesize });
      await saveToTarget(target, api.fileUrl(job.id), fileName, (written, total) =>
        setPhase({ name: 'saving', written, total: total || job.filesize }),
      );
      // Fallback downloads are read by the browser asynchronously; keep the temp file for a while.
      if (target.kind === 'picker') await api.deleteJob(job.id).catch(() => undefined);
      setPhase({ name: 'saved', fileName: target.kind === 'picker' ? target.handle.name : fileName, size: job.filesize, viaPicker: target.kind === 'picker' });
    } catch (err) {
      if (!cancelledRef.current) setPhase({ name: 'error', message: (err as Error).message });
    } finally {
      jobIdRef.current = null;
    }
  }

  async function cancel() {
    cancelledRef.current = true;
    const id = jobIdRef.current;
    setPhase(null);
    if (id) await api.deleteJob(id).catch(() => undefined);
  }


  return (
    <div id="top" className="relative min-h-screen overflow-hidden bg-paper">
      <Decorations />
      <StickyNote />
      <Header />

      <main className="relative z-10">
        <section className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-12 px-6 py-8 md:px-12 lg:min-h-[calc(100vh-112px)] lg:flex-row lg:items-center lg:px-16 lg:py-6">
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
                    onClick={() => { setInfo(null); setUrl(''); setPhase(null); inputRef.current?.focus(); }}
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
          <div className="w-full lg:w-[50%]">
            {fetching ? (
              <ResultSkeleton />
            ) : info ? (
              <ResultPanel
                info={info}
                selected={selected}
                onSelect={setSelected}
                phase={phase}
                onDownload={download}
                onCancel={cancel}
                onReset={() => setPhase(null)}
              />
            ) : (
              <div className="animate-scale-in mx-auto h-[380px] max-w-[680px] md:h-[540px]">
                <HeroIllustration />
              </div>
            )}
          </div>
        </section>

        <FeatureCards />
      </main>
    </div>
  );
}
