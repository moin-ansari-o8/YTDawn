"""
YTDawn desktop app  ->  built into YTDawn.exe with PyInstaller (see build-exe.ps1).

 - starts the local server hidden and opens the browser tab
 - tray icon (bottom-right of the taskbar): Open YT Dawn / Quit
 - clicking YTDawn.exe again while it runs just reopens the tab
 - keeps yt-dlp fresh without reinstalling: once a day it downloads the newest yt-dlp
   (+ yt-dlp-ejs) from PyPI into %LOCALAPPDATA%\\YTDawn\\pylib; the next start uses it
   instead of the copy frozen inside the exe.
 - `YTDawn.exe --stop` stops a running instance.
"""
from __future__ import annotations

import importlib.abc
import importlib.machinery
import io
import json
import os
import shutil
import sys
import threading
import time
import urllib.request
import webbrowser
import zipfile
from pathlib import Path

PORT = int(os.environ.get("YTDAWN_PORT") or 8765)   # env override is for testing a second copy
URL = f"http://127.0.0.1:{PORT}"
DATA = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "YTDawn"
os.environ.setdefault("YTDAWN_DATA", str(DATA))
PYLIB = DATA / "pylib"                 # updated yt-dlp lives here
UPDATE_STAMP = DATA / "yt-dlp-checked"
UPDATED_PACKAGES = ("yt_dlp", "yt_dlp_ejs")

# The shareable build ships ffmpeg (joins video + audio) and deno (YouTube needs a JavaScript
# runtime) in a "bin" folder next to YTDawn.exe. Put it first on PATH so yt-dlp finds them,
# so the app works on a PC that has neither installed.
_BIN = Path(sys.executable).parent / "bin" if getattr(sys, "frozen", False) else None
if _BIN and _BIN.is_dir():
    os.environ["PATH"] = str(_BIN) + os.pathsep + os.environ.get("PATH", "")


# ---------------------------------------------------------------- use the updated yt-dlp if present
class _PreferUpdated(importlib.abc.MetaPathFinder):
    """Placed FIRST in sys.meta_path so yt_dlp / yt_dlp_ejs (and all their submodules) load from
    PYLIB instead of the copy frozen into the exe."""

    def find_spec(self, name, path=None, target=None):
        top = name.split(".")[0]
        if top not in UPDATED_PACKAGES or not (PYLIB / top).is_dir():
            return None
        search = [str(PYLIB)] if "." not in name else path
        return importlib.machinery.PathFinder.find_spec(name, search)


def _activate_updated_ytdlp() -> None:
    if not (PYLIB / "yt_dlp").is_dir():
        return
    finder = _PreferUpdated()
    sys.meta_path.insert(0, finder)
    try:
        import yt_dlp  # noqa: F401  - fail fast here, not in the middle of a download
    except Exception:
        sys.meta_path.remove(finder)  # broken update: fall back to the bundled yt-dlp
        for mod in [m for m in sys.modules if m.split(".")[0] in UPDATED_PACKAGES]:
            del sys.modules[mod]
        shutil.rmtree(PYLIB, ignore_errors=True)


def _pypi_wheel(package: str) -> tuple[str, str]:
    with urllib.request.urlopen(f"https://pypi.org/pypi/{package}/json", timeout=15) as r:
        meta = json.load(r)
    version = meta["info"]["version"]
    wheel = next(u["url"] for u in meta["urls"] if u["filename"].endswith("py3-none-any.whl"))
    return version, wheel


def update_ytdlp_in_background() -> None:
    """Once a day: if PyPI has a newer yt-dlp, unpack it (and yt-dlp-ejs) into PYLIB for next start."""
    try:
        if UPDATE_STAMP.exists() and time.time() - UPDATE_STAMP.stat().st_mtime < 24 * 3600:
            return
        import yt_dlp
        latest, _ = _pypi_wheel("yt-dlp")
        DATA.mkdir(parents=True, exist_ok=True)
        UPDATE_STAMP.touch()
        if latest == yt_dlp.version.__version__:
            return
        staging = DATA / "pylib.new"
        shutil.rmtree(staging, ignore_errors=True)
        for package, folder in (("yt-dlp", "yt_dlp"), ("yt-dlp-ejs", "yt_dlp_ejs")):
            _, wheel_url = _pypi_wheel(package)
            with urllib.request.urlopen(wheel_url, timeout=60) as r:
                with zipfile.ZipFile(io.BytesIO(r.read())) as z:
                    z.extractall(staging, [n for n in z.namelist() if n.startswith(folder + "/")])
        shutil.rmtree(PYLIB, ignore_errors=True)
        staging.rename(PYLIB)
        print(f"yt-dlp {latest} downloaded; it will be used from the next start.")
    except Exception as exc:  # offline etc. - try again tomorrow
        print(f"yt-dlp update check failed: {exc}")


# ---------------------------------------------------------------- single instance helpers
def running() -> bool:
    try:
        with urllib.request.urlopen(f"{URL}/api/health", timeout=1.5) as r:
            return json.load(r).get("ok") is True
    except Exception:
        return False


def stop_running() -> None:
    try:
        urllib.request.urlopen(urllib.request.Request(f"{URL}/api/shutdown", method="POST"), timeout=3)
    except Exception:
        pass


# ---------------------------------------------------------------- tray
def run_tray() -> None:
    import pystray
    from PIL import Image

    icon_file = Path(getattr(sys, "_MEIPASS", Path(__file__).parent)) / "ytdawn.ico"
    image = Image.open(icon_file) if icon_file.exists() else Image.new("RGB", (64, 64), "#FFD43B")

    def open_app(_icon=None, _item=None):
        webbrowser.open(URL)

    def quit_app(icon, _item=None):
        icon.visible = False
        icon.stop()
        stop_running()          # cancels running downloads and ends the server
        time.sleep(1.0)
        os._exit(0)

    menu = pystray.Menu(
        pystray.MenuItem("Open YT Dawn", open_app, default=True),  # default = left click
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Quit", quit_app),
    )
    pystray.Icon("YTDawn", image, "YT Dawn - running", menu).run()


def main() -> None:
    if "--stop" in sys.argv:
        stop_running()
        return
    if running():                 # second click: just show it
        webbrowser.open(URL)
        return

    _activate_updated_ytdlp()
    import server                 # imports yt_dlp (updated one if present)

    threading.Thread(target=server.serve, kwargs={"port": PORT, "open_browser": "--no-browser" not in sys.argv}, daemon=True).start()
    threading.Thread(target=update_ytdlp_in_background, daemon=True).start()
    run_tray()


if __name__ == "__main__":
    main()
