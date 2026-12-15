"""
YTDawn Web - local web app for downloading videos (with audio) or audio only, via yt-dlp.

Run:  python server.py            (opens http://127.0.0.1:8765 in your browser)
      python server.py --no-browser --port 9000
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import sys
import threading
import time
import uuid
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import uvicorn
import yt_dlp
from fastapi import FastAPI, HTTPException
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# ---------------------------------------------------------------- paths
WEB_DIR = Path(__file__).parent.resolve()
DIST_DIR = WEB_DIR / "frontend" / "dist"
JOBS_DIR = WEB_DIR / ".jobs"
JOB_TTL_SECONDS = 60 * 60  # finished job folders are deleted after 1 hour

# ---------------------------------------------------------------- yt-dlp base options
BASE_YDL_OPTS: dict[str, Any] = {
    "quiet": True,
    "noprogress": True,        # we report progress through hooks, not the console
    "no_warnings": True,
    "noplaylist": True,          # a watch?v=..&list=.. link downloads only that video
    "windowsfilenames": True,
    "js_runtimes": {"deno": {}, "node": {}},  # YouTube needs a JS runtime; Node is installed
    "socket_timeout": 20,
    "retries": 5,
    "fragment_retries": 5,
    "continuedl": True,
}

CODEC_RANK = {"avc1": 0, "vp9": 1, "vp09": 1, "av01": 2}  # lower = preferred (compatibility)


# ================================================================ helpers
def codec_family(vcodec: str | None) -> str:
    v = (vcodec or "").lower()
    for key in ("avc1", "vp09", "vp9", "av01"):
        if v.startswith(key):
            return "vp9" if key == "vp09" else key
    return v.split(".")[0] or "unknown"


def size_of(fmt: dict | None) -> int:
    if not fmt:
        return 0
    return int(fmt.get("filesize") or fmt.get("filesize_approx") or 0)


def quality_label(fmt: dict) -> int:
    """YouTube calls a letterboxed 1920x804 stream '1080p'. Use format_note first."""
    note = fmt.get("format_note") or ""
    m = re.search(r"(\d{3,4})p", note)
    if m:
        return int(m.group(1))
    w, h = fmt.get("width") or 0, fmt.get("height") or 0
    if not (w and h):
        return h
    # letterboxed/vertical video: snap the long side to the usual 16:9 ladder (1920 -> 1080p)
    guess = round(max(w, h) * 9 / 16)
    ladder = [144, 240, 360, 480, 720, 1080, 1440, 2160, 4320]
    return min(ladder, key=lambda x: abs(x - guess))


def quality_tag(p: int) -> str:
    if p >= 4320: return "8K"
    if p >= 2160: return "4K"
    if p >= 1440: return "2K"
    if p >= 1080: return "Full HD"
    if p >= 720: return "HD"
    return "SD"


def is_audio_only(f: dict) -> bool:
    return f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")


def is_video_only(f: dict) -> bool:
    return f.get("vcodec") not in (None, "none") and f.get("acodec") in (None, "none") and bool(f.get("height"))


def is_progressive(f: dict) -> bool:
    return f.get("vcodec") not in (None, "none") and f.get("acodec") not in (None, "none") and bool(f.get("height"))


def build_options(info: dict) -> list[dict]:
    """Turn yt-dlp's format list into a short, clean list of choices.

    yt-dlp already sorts `formats` worst -> best (it accounts for original-language
    audio, DRC tracks, protocols...), so the LAST matching item is the best one.
    """
    formats = [f for f in info.get("formats") or [] if f.get("format_id")]
    audios = [f for f in formats if is_audio_only(f)]
    best_audio = audios[-1] if audios else None
    m4a = [a for a in audios if a.get("ext") == "m4a"]
    best_m4a = m4a[-1] if m4a else None
    opus = [a for a in audios if (a.get("acodec") or "").startswith("opus")]
    best_opus = opus[-1] if opus else None
    audio_for_video = best_m4a or best_audio  # AAC keeps the MP4 playable everywhere

    options: list[dict] = []

    # Direct https (DASH) streams are faster and carry sizes; ignore HLS (m3u8) duplicates when they exist.
    direct = [f for f in formats if is_video_only(f) and f.get("protocol") in ("https", "http")]
    video_pool = direct or [f for f in formats if is_video_only(f)]

    # ---- video + audio (DASH: separate streams merged by ffmpeg)
    groups: dict[tuple[int, int], dict] = {}
    for f in video_pool:
        p = quality_label(f)
        fps = int(round(f.get("fps") or 30))
        key = (p, 60 if fps > 30 else 30)
        rank = CODEC_RANK.get(codec_family(f.get("vcodec")), 9)
        cur = groups.get(key)
        # same codec rank -> later (better) item wins because formats are sorted worst->best
        if cur is None or rank <= cur["rank"]:
            groups[key] = {"fmt": f, "rank": rank}

    for (p, fps_bucket), g in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1]), reverse=True):
        v = g["fmt"]
        fmt_str = f"{v['format_id']}+{audio_for_video['format_id']}" if audio_for_video else v["format_id"]
        options.append({
            "id": f"v-{v['format_id']}",
            "kind": "video",
            "label": f"{p}p" + ("60" if fps_bucket == 60 else ""),
            "tag": quality_tag(p),
            "detail": f"{v.get('width')}×{v.get('height')} · {int(round(v.get('fps') or 0))} fps · {codec_family(v.get('vcodec')).upper()} + {(audio_for_video or {}).get('ext', '').upper() or 'no audio'}",
            "ext": "mp4",
            "size": size_of(v) + size_of(audio_for_video),
            "format": fmt_str,
            "postprocess": None,
        })

    # ---- fallback: sites with only progressive (already muxed) formats
    if not options:
        seen: set[int] = set()
        for f in reversed([f for f in formats if is_progressive(f)]):
            p = quality_label(f)
            if p in seen:
                continue
            seen.add(p)
            options.append({
                "id": f"v-{f['format_id']}", "kind": "video", "label": f"{p}p", "tag": quality_tag(p),
                "detail": f"{f.get('width')}×{f.get('height')} · {f.get('ext', '').upper()}",
                "ext": "mp4", "size": size_of(f), "format": f["format_id"], "postprocess": None,
            })

    # ---- audio only
    if best_m4a:
        options.append({
            "id": "a-m4a", "kind": "audio", "label": "M4A", "tag": "AAC",
            "detail": f"Original AAC · {int(best_m4a.get('abr') or 0)} kbps · no re-encode",
            "ext": "m4a", "size": size_of(best_m4a), "format": best_m4a["format_id"], "postprocess": None,
        })
    if best_opus:
        options.append({
            "id": "a-opus", "kind": "audio", "label": "OPUS", "tag": "Best",
            "detail": f"Original Opus · {int(best_opus.get('abr') or 0)} kbps · no re-encode",
            "ext": "opus", "size": size_of(best_opus), "format": best_opus["format_id"], "postprocess": "opus",
        })
    if best_audio:
        options.append({
            "id": "a-mp3", "kind": "audio", "label": "MP3", "tag": "320k",
            "detail": "Converted to MP3 320 kbps · plays on anything",
            "ext": "mp3", "size": 0, "format": best_audio["format_id"], "postprocess": "mp3",
        })

    # ---- nothing recognisable: let yt-dlp decide
    if not options:
        options.append({
            "id": "best", "kind": "video", "label": "BEST", "tag": "Auto",
            "detail": "Best available video and audio", "ext": "mp4", "size": 0,
            "format": "bv*+ba/b", "postprocess": None,
        })

    if options and options[0]["kind"] == "video":
        options[0]["best"] = True
    return options


# ================================================================ info cache
_info_cache: dict[str, tuple[float, dict]] = {}
_INFO_TTL = 15 * 60


def extract(url: str) -> dict:
    hit = _info_cache.get(url)
    if hit and time.time() - hit[0] < _INFO_TTL:
        return hit[1]
    with yt_dlp.YoutubeDL({**BASE_YDL_OPTS, "skip_download": True}) as ydl:
        info = ydl.extract_info(url, download=False)
    if info.get("_type") == "playlist" or "entries" in info:
        raise HTTPException(400, "That's a playlist link. Paste a single video link instead.")
    info = ydl.sanitize_info(info)
    _info_cache[url] = (time.time(), info)
    return info


def clean_url(url: str) -> str:
    url = (url or "").strip()
    if not re.match(r"^https?://", url, re.I):
        raise HTTPException(400, "Paste a full link that starts with https://")
    return url


# ================================================================ jobs
class Job:
    def __init__(self, url: str, option: dict, title: str):
        self.id = uuid.uuid4().hex[:12]
        self.url, self.option, self.title = url, option, title
        self.dir = JOBS_DIR / self.id
        self.status = "queued"        # queued|downloading|processing|done|error|cancelled
        self.stage = "Waiting to start"
        self.downloaded = 0
        self.total = option.get("size") or 0
        self.speed = 0.0
        self.eta: int | None = None
        self.error: str | None = None
        self.filepath: Path | None = None
        self.finished_at: float | None = None
        self.cancel = threading.Event()
        self._done_bytes = 0          # bytes of finished parts (video part, then audio part)

    def public(self) -> dict:
        pct = min(100.0, self.downloaded / self.total * 100) if self.total else 0.0
        if self.status in ("processing", "done"):
            pct = 100.0
        return {
            "id": self.id, "status": self.status, "stage": self.stage,
            "percent": round(pct, 1), "downloaded": self.downloaded, "total": self.total,
            "speed": self.speed, "eta": self.eta, "error": self.error,
            "filename": self.filepath.name if self.filepath else None,
            "filesize": self.filepath.stat().st_size if self.filepath and self.filepath.exists() else 0,
        }


JOBS: dict[str, Job] = {}
EXECUTOR = ThreadPoolExecutor(max_workers=2)


def run_job(job: Job) -> None:
    job.dir.mkdir(parents=True, exist_ok=True)
    opt = job.option

    def progress_hook(d: dict) -> None:
        if job.cancel.is_set():
            raise yt_dlp.utils.DownloadCancelled("Cancelled by user")
        if d["status"] == "downloading":
            job.status = "downloading"
            part_total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            vcodec = (d.get("info_dict") or {}).get("vcodec")
            job.stage = "Downloading audio" if vcodec in (None, "none") else "Downloading video"
            job.downloaded = job._done_bytes + (d.get("downloaded_bytes") or 0)
            job.total = max(job.total, job._done_bytes + part_total)
            job.speed = d.get("speed") or 0.0
            job.eta = d.get("eta")
        elif d["status"] == "finished":
            job._done_bytes += d.get("total_bytes") or d.get("downloaded_bytes") or 0
            job.downloaded = job._done_bytes

    def pp_hook(d: dict) -> None:
        if d["status"] == "started":
            name = d.get("postprocessor", "")
            if name == "Merger":
                job.status, job.stage = "processing", "Merging video + audio (ffmpeg)"
            elif name == "ExtractAudio":
                job.status, job.stage = "processing", "Converting audio (ffmpeg)"

    ydl_opts = {
        **BASE_YDL_OPTS,
        "format": opt["format"],
        "paths": {"home": str(job.dir), "temp": str(job.dir)},
        "outtmpl": "%(title).150B.%(ext)s",
        "progress_hooks": [progress_hook],
        "postprocessor_hooks": [pp_hook],
    }
    if opt["kind"] == "video":
        ydl_opts["merge_output_format"] = "mp4"
    if opt.get("postprocess") == "mp3":
        ydl_opts["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "320"}]
    elif opt.get("postprocess") == "opus":
        ydl_opts["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "opus"}]

    try:
        job.status, job.stage = "downloading", "Connecting to YouTube"
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([job.url])
        files = [p for p in job.dir.iterdir() if p.is_file() and not p.name.endswith((".part", ".ytdl"))]
        wanted = [p for p in files if p.suffix.lower() == "." + opt["ext"]]
        job.filepath = max(wanted or files, key=lambda p: p.stat().st_size)
        job.status, job.stage = "done", "Ready to save"
    except yt_dlp.utils.DownloadCancelled:
        job.status, job.stage = "cancelled", "Cancelled"
        shutil.rmtree(job.dir, ignore_errors=True)
    except Exception as exc:  # noqa: BLE001 - surface any yt-dlp/ffmpeg error to the UI
        job.status, job.stage = "error", "Failed"
        job.error = re.sub(r"\x1b\[[0-9;]*m", "", str(exc)).replace("ERROR: ", "")[:400]
    finally:
        job.finished_at = time.time()


def cleanup_old_jobs() -> None:
    now = time.time()
    for jid, job in list(JOBS.items()):
        if job.finished_at and now - job.finished_at > JOB_TTL_SECONDS:
            shutil.rmtree(job.dir, ignore_errors=True)
            JOBS.pop(jid, None)


# ================================================================ API
app = FastAPI(title="YTDawn Web")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


class InfoRequest(BaseModel):
    url: str


class JobRequest(BaseModel):
    url: str
    option_id: str


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "ffmpeg": bool(shutil.which("ffmpeg")), "yt_dlp": yt_dlp.version.__version__}


@app.post("/api/info")
def api_info(req: InfoRequest) -> dict:
    url = clean_url(req.url)
    try:
        info = extract(url)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        msg = re.sub(r"\x1b\[[0-9;]*m", "", str(exc)).replace("ERROR: ", "")
        raise HTTPException(422, f"Couldn't read that link. {msg[:300]}") from exc
    return {
        "url": url,
        "id": info.get("id"),
        "title": info.get("title") or "video",
        "channel": info.get("channel") or info.get("uploader") or "",
        "duration": info.get("duration") or 0,
        "thumbnail": info.get("thumbnail"),
        "views": info.get("view_count") or 0,
        "options": [{k: v for k, v in o.items() if k not in ("format", "postprocess")} for o in build_options(info)],
    }


@app.post("/api/jobs")
def api_create_job(req: JobRequest) -> dict:
    cleanup_old_jobs()
    url = clean_url(req.url)
    info = extract(url)
    option = next((o for o in build_options(info) if o["id"] == req.option_id), None)
    if option is None:
        raise HTTPException(400, "That quality is no longer available. Fetch the link again.")
    if (option["kind"] == "video" or option.get("postprocess")) and not shutil.which("ffmpeg"):
        raise HTTPException(500, "ffmpeg was not found on PATH. Install it to merge video and audio.")
    job = Job(url, option, info.get("title") or "video")
    JOBS[job.id] = job
    EXECUTOR.submit(run_job, job)
    return job.public()


def get_job(job_id: str) -> Job:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Download not found (it may have expired).")
    return job


@app.get("/api/jobs/{job_id}")
def api_job(job_id: str) -> dict:
    return get_job(job_id).public()


@app.get("/api/jobs/{job_id}/file")
def api_job_file(job_id: str) -> FileResponse:
    job = get_job(job_id)
    if job.status != "done" or not job.filepath or not job.filepath.exists():
        raise HTTPException(409, "The file isn't ready yet.")
    return FileResponse(job.filepath, filename=job.filepath.name, media_type="application/octet-stream")


@app.delete("/api/jobs/{job_id}")
def api_delete_job(job_id: str) -> dict:
    job = get_job(job_id)
    if job.status in ("queued", "downloading", "processing"):
        job.cancel.set()               # run_job removes the folder when it stops
    else:
        shutil.rmtree(job.dir, ignore_errors=True)
        JOBS.pop(job_id, None)
    return {"ok": True}


@app.post("/api/shutdown")
def api_shutdown() -> dict:
    """Stops the server (used by `run.py --stop`). Only reachable from this PC (TrustedHost + 127.0.0.1)."""
    for job in JOBS.values():
        job.cancel.set()
    threading.Timer(0.3, lambda: os._exit(0)).start()
    return {"ok": True}


@app.exception_handler(HTTPException)
async def http_error(_, exc: HTTPException) -> JSONResponse:
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


class UIFiles(StaticFiles):
    """Serves the built React app. index.html is never cached, so a rebuilt UI shows up at once
    (the hashed JS/CSS files it points to can be cached forever)."""

    async def get_response(self, path, scope):  # type: ignore[override]
        response = await super().get_response(path, scope)
        if response.headers.get("content-type", "").startswith("text/html"):
            response.headers["Cache-Control"] = "no-cache"
        return response


if DIST_DIR.exists():
    app.mount("/", UIFiles(directory=DIST_DIR, html=True), name="ui")


# ================================================================ entry point
def main() -> None:
    parser = argparse.ArgumentParser(description="YTDawn Web")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    if sys.stdout is None or sys.stderr is None:  # started with pythonw (no console)
        log = open(WEB_DIR / "ytdawn.log", "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or log
        sys.stderr = sys.stderr or log

    shutil.rmtree(JOBS_DIR, ignore_errors=True)  # leftovers from a previous run
    JOBS_DIR.mkdir(parents=True, exist_ok=True)
    if not DIST_DIR.exists():
        print("!! frontend/dist is missing. Run:  cd frontend && npm install && npm run build")
    if not shutil.which("ffmpeg"):
        print("!! ffmpeg not found on PATH - video+audio merging will fail.")

    url = f"http://127.0.0.1:{args.port}"
    print(f"YTDawn Web running at {url}  (Ctrl+C to stop)")
    if not args.no_browser:
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
