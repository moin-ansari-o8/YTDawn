import { useEffect, useState } from 'react';
import { RefreshCw, Smartphone, X } from 'lucide-react';
import { api, type PhoneLink } from '../lib/api';

/** Small phone button (laptop only) that opens a QR code for using YT Dawn on a phone on the same Wi-Fi. */
export function PhoneAccess() {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<PhoneLink | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    api.phone().then(setLink).catch((e: Error) => setError(e.message));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function newPin() {
    if (!confirm('Make a new QR code? Phones that scanned the old one will need to scan again.')) return;
    api.phoneReset().then(setLink).catch((e: Error) => setError(e.message));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-tactile grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-white shadow-neo-sm"
        aria-label="Use YT Dawn on your phone"
        title="Use on your phone"
      >
        <Smartphone className="h-5 w-5" strokeWidth={2.5} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-title"
            onClick={(e) => e.stopPropagation()}
            className="animate-scale-in relative w-full max-w-sm border-[3px] border-ink bg-cream-white shadow-neo-lg"
          >
            <div className="flex items-center justify-between bg-ink px-5 py-3 text-cream">
              <h2 id="phone-title" className="font-display text-sm font-bold uppercase tracking-widest">Use on your phone</h2>
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-1 hover:bg-ink-soft">
                <X className="h-4 w-4" strokeWidth={3} />
              </button>
            </div>
            <div className="grid justify-items-center gap-4 p-6 text-center">
              {error && <p className="text-sm text-coral">{error}</p>}
              {link?.error && <p className="text-sm">{link.error}</p>}
              {link?.qr && (
                <>
                  <div className="rounded-xl border-2 border-ink bg-[#FFFDF8] p-2" dangerouslySetInnerHTML={{ __html: link.qr }} />
                  <p className="text-sm font-medium text-ink-soft">
                    Connect your phone to the <b>same Wi-Fi</b> as this laptop and scan this with the camera.
                  </p>
                  <p className="break-all rounded-lg bg-cream-dark px-3 py-2 font-mono text-[11px]">{link.url}</p>
                  <ul className="list-disc space-y-1 pl-5 text-left text-xs text-ink-muted">
                    <li>YT Dawn must be running on this laptop.</li>
                    <li>If Windows asks to allow access, choose <b>Allow</b> (private networks).</li>
                    <li>The code is a key: anyone without it is blocked.</li>
                  </ul>
                  <button onClick={newPin} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold hover:bg-cream-dark">
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.5} /> Make a new code
                  </button>
                </>
              )}
              {!link && !error && <p className="text-sm text-ink-muted">Loading…</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
