# 🎬 YTDawn - YouTube Audio/Video Downloader

Fast, clean YouTube downloader with CLI support and smart caching. Built with Python and yt-dlp for reliable, high-quality downloads.

## ✨ Features

- 🎵 **High-Quality Audio** - Downloads in OPUS format (best quality/size ratio)
- 🖥️ **Global CLI Access** - Run `ytdawn` from anywhere on your system
- ⚡ **Smart Metadata Caching** - Fetches video info once, uses forever (saves time)
- 🔄 **Auto-Resume Downloads** - Interrupted downloads continue automatically
- 📊 **Live Progress Bar** - Real-time download speed and progress tracking
- 🔁 **Auto-Reload** - Detects newly added links after each batch
- 🎯 **Duplicate Detection** - Automatically skips already downloaded files
- 💾 **JSON-Based Tracking** - Simple, editable download history
- 📋 **Clean Console Output** - Minimal noise, maximum clarity
- 🔒 **Safe Interruption** - Graceful Ctrl+C handling

## 📦 Installation & Setup

### 1. Install Dependencies

```bash
pip install -r requirements.txt
```

**Required:** `yt-dlp` (the downloader engine)

### 2. Add YTDawn to System PATH (Recommended)

This allows you to run `ytdawn` from **any** directory in your terminal.

#### **Windows:**

**Option A: Using GUI (Easy)**

1. Press `Win + X` and select **System**
2. Click **Advanced system settings** (right side)
3. Click **Environment Variables** button
4. Under **User variables**, select **Path** and click **Edit**
5. Click **New** and add: `W:\workplace-1\ytdawn` (adjust to your actual path)
6. Click **OK** on all dialogs
7. **Restart your terminal** or open a new one

**Option B: Using PowerShell (Fast)**

```powershell
# Add to current user's PATH (permanent)
[Environment]::SetEnvironmentVariable(
    "Path",
    [Environment]::GetEnvironmentVariable("Path", "User") + ";W:\workplace-1\ytdawn",
    "User"
)
```

**Verify Installation:**

```bash
# Close and reopen terminal, then try:
ytdawn --help
```

#### **Linux/Mac:**

Add this line to your `~/.bashrc` or `~/.zshrc`:

```bash
export PATH="$PATH:/path/to/ytdawn"
```

Then reload: `source ~/.bashrc`

### 3. Verify Setup

```bash
ytdawn -la  # Should list audio links (or show "No links found")
```

## 🚀 Quick Start

### **Two Ways to Use YTDawn:**

#### **1. CLI Mode (Fast & Direct) - Recommended**

```bash
# Download all pending audio files
ytdawn -da

# List audio links
ytdawn -la

# Add a new audio link and download
ytdawn -aa "https://youtube.com/watch?v=xxxxx"
ytdawn -da

# Show all available commands
ytdawn --help
```

#### **2. Interactive Menu Mode**

```bash
# Just run ytdawn without arguments
ytdawn
```

This launches an interactive menu with numbered options.

## 📝 All CLI Commands

| Command | Description | Example |
|---------|-------------|---------|
| `ytdawn -la` | List all audio links | `ytdawn -la` |
| `ytdawn -lv` | List all video links | `ytdawn -lv` |
| `ytdawn -da` | Download all pending audio | `ytdawn -da` |
| `ytdawn -dv` | Download all pending video | `ytdawn -dv` |
| `ytdawn -aa <URL>` | Add audio link | `ytdawn -aa "https://youtu.be/abc123"` |
| `ytdawn -av <URL>` | Add video link | `ytdawn -av "https://youtu.be/abc123"` |
| `ytdawn` | Launch interactive menu | `ytdawn` |
| `ytdawn --help` | Show help message | `ytdawn --help` |

## 💡 Usage Workflows

### **Workflow 1: Quick Single Download**

```bash
ytdawn -aa "https://youtube.com/watch?v=xxxxx"
ytdawn -da
```

### **Workflow 2: Bulk Add + Download**

1. Open `downloads.json` in any text editor
2. Add multiple links:
   ```json
   {
     "audio": {
       "links": [
         {"link": "https://youtube.com/watch?v=xxxxx"},
         {"link": "https://youtube.com/watch?v=yyyyy"},
         {"link": "https://youtube.com/watch?v=zzzzz"}
       ]
     }
   }
   ```
3. Run: `ytdawn -da`
4. The script fetches metadata, shows preview, then downloads all

### **Workflow 3: Add While Running (Auto-Reload)**

1. Start downloads: `ytdawn -da`
2. While running, open `downloads.json` in another window
3. Add new links and save
4. YTDawn auto-detects new links after current batch finishes
5. Downloads continue automatically!

## 📁 File Structure & Configuration

```
ytdawn/
├── ytdawn.py              # Main Python script (all logic)
├── ytdawn.bat             # Windows launcher for CLI access
├── downloads.json         # Download tracking & metadata cache
├── downloads-example.json # Example structure (reference)
├── requirements.txt       # Python dependencies
└── README.md             # This file
```

### **downloads.json Structure**

```json
```json
{
  "audio": {
    "links": [
      {
        "link": "https://youtube.com/watch?v=xxxxx",
        "title": "Cool Music Track",
        "is_downloaded": false,
        "format": "opus",
        "path": "",
        "filesize": 0
      }
    ]
  },
  "video": {
    "links": []
  },
  "meta": {
    "default-path": "downloads"
  }
}
```

**Field Explanations:**
- `link` - YouTube URL (required, add manually)
- `title` - Video title (auto-fetched by script)
- `is_downloaded` - Download status (auto-updated by script)
- `format` - Audio format (auto-set to "opus" for audio)
- `path` - Download location (auto-filled when downloaded)
- `filesize` - File size in bytes (auto-fetched for preview)
- `default-path` - Where files download to (editable)

**What You Can Edit:**
- Add new `{"link": "URL"}` entries - the script fills the rest
- Change `default-path` to customize download location
- Manually set `is_downloaded: true` to skip re-downloading

**What Script Auto-Manages:**
- Fetches titles and filesizes automatically
- Updates download status after completion
- Detects duplicates in filesystem
- Normalizes missing fields for manually added links

## 🎯 How It Works

### **Phase 1: Metadata Fetch (Smart Caching)**
```
⏳ Fetching metadata for 3 link(s)...
  [3/3] Fetching...
```
- Fetches title & filesize for new/uncached links only
- Cached entries load instantly (no re-fetch)
- Uses yt-dlp's `--dump-json` (fast, no download)

### **Phase 2: Preview**
```
Pending downloads:
--------------------------------------------------
Ghibli Chill – Studying, co...              106.9 MB
Lo-fi Beats for Deep Focus                   72.1 MB
Relaxing Piano Music                         45.3 MB
--------------------------------------------------
Total: 3 files | 224.3 MB
```
- Shows what will download before starting
- Displays total size for bandwidth planning
- Truncates long titles for clean display

### **Phase 3: Download**
```
Downloading:

▶ Ghibli Chill – Studying, co...
[██████████████████░░░░░░░░░░] 65.3% @ 3.2 MiB/s
```
- Downloads one file at a time
- Shows real-time progress bar
- Displays current download speed
- Auto-resumes interrupted downloads (`--continue` flag)
- Updates JSON after each successful download

### **Phase 4: Auto-Reload**
```
✅ Batch completed! Checking for new links...
```
- Reloads `downloads.json` automatically
- Detects newly added links
- Continues downloading new items
- Loops until no pending downloads remain

## 📊 Console Output Examples

**Listing Links:**
```bash
$ ytdawn -la

AUDIO Links (5 total):
------------------------------------------------------------
1. ✅ Ghibli Chill – Studying, coffee, reading, healing
2. ✅ One Piece Lofi Mix Vol.9 🏴‍☠️ | Relax, Sleep, Study
3. ⏳ Soothing, relaxing music reduces stress
4. ⏳ Heavenly Music 🎻 Relaxing Violin, Cello & Piano
5. ⏳ Chinese Zen Music: Bamboo flute, Erhu & Guzheng
```

**Adding a Link:**
```bash
$ ytdawn -aa "https://youtu.be/abc123"
✅ Added audio link: https://youtu.be/abc123
```

**Downloading:**
```bash
$ ytdawn -da

⏳ Fetching metadata for 2 link(s)...
  [2/2] Fetching...

Pending downloads:
--------------------------------------------------
Soothing, relaxing music red...              89.4 MB
Heavenly Music 🎻 Relaxing ...              134.7 MB
--------------------------------------------------
Total: 2 files | 224.1 MB

Downloading:

▶ Soothing, relaxing music red...
[████████████████████████████████] 100%
Completed

▶ Heavenly Music 🎻 Relaxing ...
[██████████████████░░░░░░░░░░] 63.8% @ 4.1 MiB/s
```

## 🛠️ Advanced Configuration

### **Custom Download Location**

**Option 1: Edit JSON directly**
```json
{
  "meta": {
    "default-path": "D:\\Music\\YouTube"
  }
}
```

**Option 2: Use interactive menu**
```bash
ytdawn
# Select option 6: Change Download Path
```

### **Prevent Re-Downloads**

The script automatically detects duplicates by:
1. Comparing titles with existing `.opus` files in download folder
2. Checking first 30 characters for partial matches
3. Auto-marking as downloaded if found

**Manual override:**
```json
{
  "link": "...",
  "is_downloaded": true  ← Set this to skip
}
```

### **Running Without PATH**

If you didn't add to PATH, you can still run:

```bash
# Navigate to ytdawn folder
cd W:\workplace-1\ytdawn

# Run directly
python ytdawn.py -da

# Or use batch file
ytdawn.bat -da
```

## 🧩 Integration with Other Tools

### **Run from Anywhere (with PATH setup)**

```bash
# Add links from any terminal location
cd C:\Users\YourName\Documents
ytdawn -aa "https://youtu.be/xyz789"

# Download from another directory
cd D:\Projects
ytdawn -da
```

The script always uses its own directory for `downloads.json`, so it works regardless of your current location.

### **Automation Examples**

**Windows Task Scheduler:**
```batch
# Create a .bat file with:
@echo off
W:\workplace-1\ytdawn\ytdawn.bat -da
```
Schedule this to run daily at 2 AM to auto-download new links.

**PowerShell Script:**
```powershell
# Auto-add and download
ytdawn -aa "https://youtu.be/newvideo"
ytdawn -da
```

## 🔧 Troubleshooting

### **Error: "yt-dlp not found"**

**Solution:**
```bash
pip install yt-dlp
```

**Verify:**
```bash
yt-dlp --version
```

### **Error: "No audio links found" when using CLI**

**Cause:** Running from wrong directory and PATH not set

**Solution:**
```bash
# Either add to PATH (see Installation section)
# Or navigate to ytdawn folder first:
cd W:\workplace-1\ytdawn
ytdawn -da
```

### **Downloads won't resume after interruption**

**Already handled!** YTDawn uses `--continue` flag automatically. Just run `ytdawn -da` again, and it resumes from where it stopped.

### **Script says "already downloaded" but file doesn't exist**

**Cause:** Moved/deleted file but JSON still marked it as downloaded

**Solution:**
```json
// In downloads.json, find the link and change:
"is_downloaded": true  →  "is_downloaded": false
```

### **ytdawn command not recognized**

**Cause:** PATH not set correctly or terminal not restarted

**Solutions:**
1. **Restart terminal** after adding to PATH
2. Run `refreshenv` (if using Chocolatey)
3. Log out and back in (Windows)
4. Use full path: `W:\workplace-1\ytdawn\ytdawn.bat -da`

## 💡 Pro Tips

✨ **Add links while downloading** - The script auto-reloads after each batch

✨ **Metadata is cached** - Second run with same links is instant (no re-fetch)

✨ **Press Ctrl+C anytime** - Graceful shutdown, downloads resume next time

✨ **Use `-da` for hands-free** - Perfect for batch operations

✨ **Edit JSON for bulk adds** - Faster than CLI for 10+ links

✨ **Check filesizes before downloading** - Preview shows total bandwidth needed

✨ **Duplicate detection is automatic** - Never downloads same file twice

## 🔐 Data Privacy

- **Your data stays local** - `downloads.json` is now in `.gitignore`
- **No telemetry** - Script doesn't send any data anywhere
- **Open source** - Review all code in `ytdawn.py`

## 📋 Requirements

- **Python 3.7+** (uses `pathlib`, f-strings)
- **yt-dlp** (the downloader engine)
- **Windows/Linux/Mac** (cross-platform compatible)

Install all at once:
```bash
pip install -r requirements.txt
```

## 🚦 Current Status

**Implemented:**
- ✅ Audio downloads (OPUS format)
- ✅ CLI commands
- ✅ Interactive menu
- ✅ Smart caching
- ✅ Auto-resume
- ✅ Duplicate detection
- ✅ Live progress bars
- ✅ Auto-reload

**Planned:**
- ⏳ Video downloads (format selection)
- ⏳ Playlist support
- ⏳ Custom audio format selection
- ⏳ Parallel downloads

## 🎯 How It Works

### **Phase 1: Metadata Fetch (Smart Caching)**

```
⏳ Fetching metadata for 2 link(s)...
  [2/2] Fetching...

Pending downloads:
--------------------------------------------------
Ghibli Chill – Studying, co...              106.9 MB
Lo-fi Beats for Deep Focus                   72.1 MB
--------------------------------------------------
Total: 2 files | 179.0 MB

Downloading:

▶ Ghibli Chill – Studying, co...
[██████████████████░░░░░░░░░░] 65.3% @ 3.2 MiB/s
```

## � License

Free to use. Respect copyright laws when downloading content.

## 🙏 Credits

Built with [yt-dlp](https://github.com/yt-dlp/yt-dlp) - The best YouTube downloader library.

## 🆘 Support

**Issues or Questions?**
- Check the Troubleshooting section above
- Review `ytdawn.py` source code (well-documented)
- Verify yt-dlp is installed: `yt-dlp --version`

---

**Fast. Clean. Simple.** ⚡

Made with ❤️ for efficient YouTube downloading
````

## 🌐 Web app (video + audio, pick quality, choose folder)

1. One time: right-click **`install-shortcuts.ps1`** > Run with PowerShell. This adds a **YT Dawn** icon to your Desktop and Start menu. (Or double-click **`ytdawn-web.bat`** to run it in a console.)
   Clicking the icon starts YT Dawn silently in the background; clicking it again just reopens the tab. Start menu > **Stop YT Dawn** stops it.
2. The browser opens http://127.0.0.1:8765. Paste a link, press **Find qualities**, pick a quality, press **Download**, and choose the folder in the Save window.

Needs Python 3.10+, ffmpeg on PATH, and Node.js (yt-dlp uses it for YouTube). Use Chrome or Edge for the folder picker.
yt-dlp updates itself once a day on start. Options: `ytdawn-web.bat --port 9000`, `ytdawn-web.bat --no-browser`.
To change the UI: `cd web\frontend`, `npm install`, `npm run build`.
