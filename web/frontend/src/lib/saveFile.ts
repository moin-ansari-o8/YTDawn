// "Where do you want to save?" — uses the browser's native Save dialog.
//
// Chrome / Edge / Opera: window.showSaveFilePicker() opens the real Windows "Save As"
// window, where the user chooses the folder and file name. It MUST be called directly
// inside the click handler (a user gesture), BEFORE any await, or the browser blocks it.
// Firefox / Safari: no picker API. We fall back to a normal download; the browser saves
// to Downloads, or asks where if "Always ask where to save files" is on in its settings.

type PickerType = { description: string; accept: Record<string, string[]> };
type SaveFilePickerOptions = { suggestedName?: string; id?: string; startIn?: string; types?: PickerType[] };

declare global {
  interface Window {
    showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>;
  }
}

export type SaveTarget = { kind: 'picker'; handle: FileSystemFileHandle } | { kind: 'fallback' };

const MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4a: 'audio/mp4',
  opus: 'audio/ogg',
  mp3: 'audio/mpeg',
};

export const supportsPicker = typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';

/** Returns null when the user closes the dialog with Cancel. */
export async function askWhereToSave(baseName: string, ext: string): Promise<SaveTarget | null> {
  if (!supportsPicker) return { kind: 'fallback' };
  try {
    const handle = await window.showSaveFilePicker!({
      suggestedName: `${baseName}.${ext}`,
      id: 'ytdawn-save',     // browser remembers the last folder used with this id
      startIn: 'downloads',
      types: [{ description: `${ext.toUpperCase()} file`, accept: { [MIME[ext] ?? 'application/octet-stream']: [`.${ext}`] } }],
    });
    return { kind: 'picker', handle };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

/** Streams the finished file from the server into the chosen location. */
export async function saveToTarget(
  target: SaveTarget,
  url: string,
  fileName: string,
  onProgress: (written: number, total: number) => void,
): Promise<void> {
  if (target.kind === 'fallback') {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Could not read the file from the server (${res.status}).`);
  const total = Number(res.headers.get('Content-Length')) || 0;
  const writable = await target.handle.createWritable();
  const reader = res.body.getReader();
  let written = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await writable.write(value);
      written += value.byteLength;
      onProgress(written, total);
    }
    await writable.close();
  } catch (err) {
    await writable.abort().catch(() => undefined);
    throw err;
  }
}
