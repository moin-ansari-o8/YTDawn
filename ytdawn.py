#!/usr/bin/env python3
"""
YTDawn - YouTube Audio/Video Downloader
Simple and clean downloader using yt-dlp with minimal console output
"""

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path


class YTDawn:
    def __init__(self, json_file="downloads.json"):
        # Get the directory where the script is located
        self.script_dir = Path(__file__).parent.resolve()
        # Always use the script's directory for the JSON file
        self.json_file = self.script_dir / json_file
        self.data = self.load_json()

    def load_json(self):
        """Load the downloads JSON file or create new one"""
        if not self.json_file.exists():
            default_data = {
                "audio": {"links": []},
                "video": {"links": []},
                "meta": {"default-path": "downloads"},
            }
            with open(self.json_file, "w", encoding="utf-8") as f:
                json.dump(default_data, f, indent=2)
            return default_data

        with open(self.json_file, "r", encoding="utf-8") as f:
            return json.load(f)

    def save_json(self):
        """Save data back to JSON file"""
        with open(self.json_file, "w", encoding="utf-8") as f:
            json.dump(self.data, f, indent=2, ensure_ascii=False)

    def get_root_folder_gui(self):
        """Prompt user for root download directory using a GUI."""
        import tkinter as tk
        from tkinter import filedialog
        
        root = tk.Tk()
        root.withdraw() # Hide the main window
        root.attributes('-topmost', True) # Bring the dialog to the front
        print("\n📂 Please select a root folder for your downloads in the popup window...")
        folder_selected = filedialog.askdirectory(parent=root, title="Select Root Download Folder")
        root.destroy()
        return folder_selected

    def get_download_path(self, interactive=False):
        """Get the download path from meta or use default"""
        default_path = self.data.get("meta", {}).get("default-path", "downloads")
        
        if interactive and default_path == "downloads":
            # First time setup via GUI
            new_path = self.get_root_folder_gui()
            if new_path:
                default_path = new_path
                self.data.setdefault("meta", {})["default-path"] = default_path
                self.save_json()

        Path(default_path).mkdir(parents=True, exist_ok=True)
        return default_path

    def find_link(self, link, media_type):
        """Find a link in the specified media type list"""
        links = self.data.get(media_type, {}).get("links", [])
        for i, item in enumerate(links):
            if item.get("link") == link:
                return i, item
        return None, None

    def add_or_update_link(self, link, media_type):
        """Add new link or update existing one"""
        idx, existing = self.find_link(link, media_type)

        if existing is None:
            # Add new link
            new_entry = {
                "link": link,
                "title": "",
                "is_downloaded": False,
                "format": "opus" if media_type == "audio" else "",
                "path": "",
            }
            self.data[media_type]["links"].append(new_entry)
            self.save_json()
            return new_entry
        else:
            return existing

    def normalize_links(self, media_type):
        """Normalize manually added links - ensure all fields exist"""
        links = self.data.get(media_type, {}).get("links", [])
        modified = False

        for item in links:
            # Ensure required fields exist
            if "link" not in item:
                continue  # Skip invalid entries

            if "is_downloaded" not in item:
                item["is_downloaded"] = False
                modified = True

            if "format" not in item:
                item["format"] = "opus" if media_type == "audio" else ""
                modified = True

            if "path" not in item:
                item["path"] = ""
                modified = True

            if "title" not in item:
                item["title"] = ""
                modified = True

            if "filesize" not in item:
                item["filesize"] = 0
                modified = True

        if modified:
            self.save_json()

        return modified

    def get_video_title(self, link):
        """Fetch video title from YouTube using yt-dlp (silent, fast)"""
        try:
            cmd = [
                sys.executable,
                "-m",
                "yt_dlp",
                "--get-title",
                "--no-warnings",
                "--no-playlist",
                "--skip-download",
                link,
            ]
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                check=True,
                timeout=10,  # 10 second timeout
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
            title = result.stdout.strip()
            return title if title else ""
        except subprocess.TimeoutExpired:
            return "[Timeout]"
        except:
            return ""

    def get_video_metadata(self, link):
        """Fetch title and filesize from YouTube (silent)"""
        try:
            cmd = [
                sys.executable,
                "-m",
                "yt_dlp",
                "--no-warnings",
                "--no-playlist",
                "--dump-json",
                "-f",
                "bestaudio",
                link,
            ]
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                check=True,
                timeout=15,  # 15 second timeout
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
            data = json.loads(result.stdout.strip())
            title = data.get("title", "")
            filesize = data.get("filesize") or data.get("filesize_approx", 0)
            return title, filesize
        except subprocess.TimeoutExpired:
            return "[Timeout]", 0
        except:
            return "", 0

    def scan_downloaded_files(self, download_path):
        """Scan directory and return set of normalized filenames"""
        if not os.path.exists(download_path):
            return set()

        downloaded = set()
        for file in Path(download_path).glob("*.opus"):
            # Normalize filename: remove extension and common yt-dlp suffixes
            name = file.stem
            # Remove [videoID] patterns
            name = re.sub(r"\s*\[[\w-]+\]\s*$", "", name)
            downloaded.add(name.lower().strip())

        return downloaded

    def is_already_downloaded(self, title, downloaded_files):
        """Check if a title matches any downloaded file"""
        if not title:
            return False
        normalized_title = title.lower().strip()
        # Also check partial matches (first 30 chars)
        title_prefix = (
            normalized_title[:30] if len(normalized_title) > 30 else normalized_title
        )

        for downloaded in downloaded_files:
            if normalized_title == downloaded or title_prefix in downloaded:
                return True
        return False

    def format_size(self, size_bytes):
        """Format bytes to MB or GB"""
        if size_bytes == 0:
            return "Unknown"
        mb = size_bytes / (1024 * 1024)
        if mb >= 1024:
            return f"{mb / 1024:.1f} GB"
        return f"{mb:.1f} MB"

    def download_audio(self, link, title="", custom_path=None):
        """Download audio using yt-dlp with minimal output"""
        download_path = custom_path if custom_path else self.get_download_path()

        # Display title (truncated to 30 chars)
        display_title = title if title else link
        if len(display_title) > 30:
            display_title = display_title[:30] + "..."
        print(f"\n▶ {display_title}")

        cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "-x",
            "-f",
            "bestaudio",
            "--audio-format",
            "opus",
            "-P",
            download_path,
            "--continue",  # Resume partial downloads
            "--no-warnings",
            "--no-playlist",
            "--quiet",
            "--progress",
            "--newline",
            link,
        ]

        try:
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                universal_newlines=True,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )

            last_progress = ""
            error_log = []
            for line in process.stdout:
                line = line.strip()
                if not line:
                    continue

                if "ERROR:" in line or "WARNING:" in line and "ffmpeg" in line.lower():
                    error_log.append(line)

                # Filter progress lines
                if "[download]" in line and "%" in line:
                    # Extract percentage and speed
                    percent_match = re.search(r"(\d+(?:\.\d+)?%)", line)
                    speed_match = re.search(r"at\s+([\d.]+\s*[KMG]iB/s)", line)

                    if percent_match:
                        progress = percent_match.group(1)
                        speed = speed_match.group(1) if speed_match else ""

                        if progress != last_progress:
                            # Simple progress bar
                            percent = float(progress.rstrip("%"))
                            bar_length = 30
                            filled = int(bar_length * percent / 100)
                            bar = "█" * filled + "░" * (bar_length - filled)

                            # Show speed on the right if available
                            if speed:
                                print(
                                    f"\r[{bar}] {progress} @ {speed}",
                                    end="",
                                    flush=True,
                                )
                            else:
                                print(f"\r[{bar}] {progress}", end="", flush=True)
                            last_progress = progress

            process.wait()

            if process.returncode == 0:
                print(f"\r[{'█' * 30}] 100%" + " " * 20)  # Clear speed text
                print("Completed\n")
                return True, title
            else:
                print(f"\nFailed")
                if error_log:
                    print("  Reason:")
                    for err in error_log[-3:]: # Show last 3 relevant errors
                        print(f"  > {err}")
                print()
                return False, ""

        except FileNotFoundError:
            print("❌ Error: yt-dlp not found. Please install it first:")
            print("   pip install yt-dlp")
            return False, ""
        except Exception as e:
            print(f"\nFailed: {str(e)}\n")
            return False, ""

    def download_video(self, link, title="", custom_path=None):
        """Download best video + best audio and merge them into one MP4 (needs ffmpeg)."""
        download_path = custom_path if custom_path else self.get_download_path()
        display_title = title if title else link
        if len(display_title) > 30:
            display_title = display_title[:30] + "..."
        print(f"\n▶ {display_title}")
        cmd = [
            sys.executable, "-m", "yt_dlp",
            "-f", "bv*[vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b",
            "--merge-output-format", "mp4",
            "-P", download_path,
            "--continue", "--no-warnings", "--no-playlist",
            "--quiet", "--progress", "--newline",
            link,
        ]
        try:
            result = subprocess.run(cmd, text=True, capture_output=True,
                                    creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        except Exception as e:
            print(f"\nFailed: {e}\n")
            return False, ""
        if result.returncode == 0:
            print("Completed\n")
            return True, title
        print("\nFailed")
        for err in [l for l in (result.stdout + result.stderr).splitlines() if "ERROR" in l][-3:]:
            print(f"  > {err}")
        return False, ""

    def process_downloads(self, media_type):
        """Process all pending downloads with clean preview and download phases"""

        while True:  # Loop to check for new links
            # Reload JSON to get any newly added links
            self.data = self.load_json()
            links = self.data.get(media_type, {}).get("links", [])

            if not links:
                print(f"\n📭 No {media_type} links found in {self.json_file}")
                return

            # Normalize manually added links
            self.normalize_links(media_type)

            # Get download path and scan for existing files
            download_path = self.get_download_path()
            downloaded_files = self.scan_downloaded_files(download_path)

            # Collect pending links with metadata
            pending_items = []

            # Count total pending items for progress indication
            pending_count = sum(
                1 for item in links if not item.get("is_downloaded", False)
            )

            # Count how many need metadata fetch
            need_fetch = sum(
                1
                for item in links
                if not item.get("is_downloaded", False)
                and (not item.get("title") or not item.get("filesize"))
            )

            if need_fetch > 0:
                print(f"\n⏳ Fetching metadata for {need_fetch} link(s)...")

            processed = 0
            fetched = 0
            for item in links:
                # Skip if already marked as downloaded in JSON
                if item.get("is_downloaded", False):
                    continue

                link = item["link"]
                processed += 1

                # Check if we already have metadata cached
                title = item.get("title", "")
                filesize = item.get("filesize", 0)

                # Only fetch if metadata is missing
                if not title or not filesize:
                    fetched += 1
                    # Show progress only when actually fetching
                    print(
                        f"\r  [{fetched}/{need_fetch}] Fetching...", end="", flush=True
                    )
                    # Fetch metadata silently
                    title, filesize = self.get_video_metadata(link)

                    # Update metadata in JSON
                    idx, _ = self.find_link(link, media_type)
                    if idx is not None:
                        if title and title != "[Timeout]":
                            self.data[media_type]["links"][idx]["title"] = title
                        if filesize:
                            self.data[media_type]["links"][idx]["filesize"] = filesize
                        self.save_json()

                # Check if file already exists in directory
                if self.is_already_downloaded(title, downloaded_files):
                    # Mark as downloaded in JSON
                    idx, _ = self.find_link(link, media_type)
                    if idx is not None:
                        self.data[media_type]["links"][idx]["is_downloaded"] = True
                        self.data[media_type]["links"][idx]["title"] = title
                        self.data[media_type]["links"][idx]["path"] = download_path
                    continue

                pending_items.append(
                    {
                        "item": item,
                        "link": link,
                        "title": title if title else link,
                        "filesize": filesize,
                    }
                )

            # Save any updates (files detected as already downloaded and titles updated)
            self.save_json()

            # Clear progress line
            if need_fetch > 0:
                print("\r" + " " * 50 + "\r", end="", flush=True)

            if not pending_items:
                print(f"✅ All {media_type} links are already downloaded!")
                return  # Exit the loop - no more pending downloads

            # ===== PREVIEW PHASE =====
            print("\nPending downloads:")
            print("-" * 50)

            total_size = 0
            max_title_len = 30  # Maximum title display length

            for item in pending_items:
                title = item["title"]
                size = item["filesize"]

                # Truncate long titles
                if len(title) > max_title_len:
                    display_title = title[: max_title_len - 3] + "..."
                else:
                    display_title = title

                size_str = self.format_size(size)

                # Right-align size in a 12-char field
                print(f"{display_title:<30} {size_str:>12}")
                total_size += size

            print("-" * 50)
            print(f"Total: {len(pending_items)} files | {self.format_size(total_size)}")

            # ===== DOWNLOAD PHASE =====
            print("\nDownloading:")

            for item in pending_items:
                link = item["link"]
                title = item["title"]

                # Update path BEFORE downloading (in case of interruption)
                idx, _ = self.find_link(link, media_type)
                if idx is not None:
                    self.data[media_type]["links"][idx]["path"] = download_path
                    self.save_json()

                if media_type == "audio":
                    success, fetched_title = self.download_audio(link, title)
                elif media_type == "video":
                    success, fetched_title = self.download_video(link, title)
                else:
                    success, fetched_title = False, ""

                if success:
                    # Mark as downloaded and update title if needed
                    idx, _ = self.find_link(link, media_type)
                    if idx is not None:
                        self.data[media_type]["links"][idx]["is_downloaded"] = True
                        if fetched_title:
                            self.data[media_type]["links"][idx]["title"] = fetched_title
                        elif title and title != link:
                            self.data[media_type]["links"][idx]["title"] = title
                        self.save_json()

            print("\n✅ Batch completed! Checking for new links...")
            # Loop continues - will reload JSON and check for new links

    def add_link_interactive(self, media_type):
        """Interactive link addition"""
        print(f"\n➕ Add new {media_type} link")
        link = input("Enter URL (or 'back' to return): ").strip()

        if link.lower() == "back" or not link:
            return

        self.add_or_update_link(link, media_type)
        print(f"✅ Added {media_type} link: {link}")

    def show_menu(self):
        """Show main menu"""
        while True:
            print("\n" + "=" * 60)
            print("🎬 YTDawn - YouTube Downloader")
            print("=" * 60)
            print("\n📂 Current download folder:", self.get_download_path())

            audio_count = len(self.data.get("audio", {}).get("links", []))
            video_count = len(self.data.get("video", {}).get("links", []))

            audio_pending = len(
                [
                    l
                    for l in self.data.get("audio", {}).get("links", [])
                    if not l.get("is_downloaded", False)
                ]
            )
            video_pending = len(
                [
                    l
                    for l in self.data.get("video", {}).get("links", [])
                    if not l.get("is_downloaded", False)
                ]
            )

            print(f"🎵 Audio links: {audio_count} total, {audio_pending} pending")
            print(f"📹 Video links: {video_count} total, {video_pending} pending")
            print(f"\n💡 Tip: You can manually add links to {self.json_file}")
            print('   Just add: {{"link": "YOUR_URL"}} and run option 1 or 2')

            print("\n" + "-" * 60)
            print("1. Download Audio")
            print("2. Download Video (MP4, best quality with audio)")
            print("3. Add Audio Link")
            print("4. Add Video Link")
            print("5. View All Links")
            print("6. Change Download Path")
            print("7. Exit")
            print("-" * 60)

            choice = input("\nSelect option (1-7): ").strip()

            if choice == "1":
                self.process_downloads("audio")
            elif choice == "2":
                self.process_downloads("video")
            elif choice == "3":
                self.add_link_interactive("audio")
            elif choice == "4":
                self.add_link_interactive("video")
            elif choice == "5":
                self.view_all_links()
            elif choice == "6":
                self.change_download_path()
            elif choice == "7":
                print("\n👋 Goodbye!")
                sys.exit(0)
            else:
                print("❌ Invalid option. Please try again.")

    def view_all_links(self):
        """Display all links from JSON"""
        print("\n" + "=" * 60)
        print("📋 All Links")
        print("=" * 60)

        # First, check and fetch missing titles
        for media_type in ["audio", "video"]:
            links = self.data.get(media_type, {}).get("links", [])
            missing_titles = [item for item in links if not item.get("title")]

            if missing_titles:
                print(
                    f"\n⏳ Fetching {len(missing_titles)} missing {media_type} title(s)..."
                )
                for idx, item in enumerate(missing_titles, 1):
                    print(
                        f"\r  [{idx}/{len(missing_titles)}] Fetching...",
                        end="",
                        flush=True,
                    )

                    # Use get_video_title with timeout (faster than get_video_metadata)
                    title = self.get_video_title(item["link"])

                    if title and title != "[Timeout]":
                        # Find and update the item in the main list
                        link_idx, _ = self.find_link(item["link"], media_type)
                        if link_idx is not None:
                            self.data[media_type]["links"][link_idx]["title"] = title
                    elif title == "[Timeout]":
                        # Mark timeout but continue
                        link_idx, _ = self.find_link(item["link"], media_type)
                        if link_idx is not None:
                            self.data[media_type]["links"][link_idx][
                                "title"
                            ] = "[Failed to fetch]"

                print("\r" + " " * 50 + "\r", end="", flush=True)
                self.save_json()
                print(f"✅ Updated {len(missing_titles)} title(s)")

        # Now display all links with titles
        for media_type in ["audio", "video"]:
            links = self.data.get(media_type, {}).get("links", [])
            print(f"\n{media_type.upper()} ({len(links)} links):")

            if not links:
                print("  (none)")
            else:
                for i, item in enumerate(links, 1):
                    status = "✅" if item.get("is_downloaded", False) else "⏳"
                    title = item.get("title", "")
                    # Truncate long titles to 40 chars for viewing
                    if title:
                        display_title = (
                            title if len(title) <= 40 else title[:40] + "..."
                        )
                        print(f"  {i}. {status} {display_title}")
                    else:
                        print(f"  {i}. {status} {item['link']}")

    def direct_download(self, url, use_last=False):
        """Handle direct 'ytdawn <url>' and 'ytdawn -1 <url>' commands."""
        # 1. Fetch metadata to get the title
        print(f"⏳ Fetching metadata for direct download...")
        title, filesize = self.get_video_metadata(url)
        if not title or title == "[Timeout]":
            title = url
            
        print(f"🎵 Found: {title}\n")
        
        # 2. Get root path (with interactive GUI if it's the first time)
        root_path = self.get_download_path(interactive=True)
        
        # 3. Handle subfolder routing
        last_used = self.data.get("meta", {}).get("last-used-folder", "")
        chosen_subfolder = ""
        
        if use_last:
            if last_used:
                chosen_subfolder = last_used
                print(f"✅ Using last folder: {chosen_subfolder}")
            else:
                print("⚠️ No last used folder found. Using root folder.")
                chosen_subfolder = ""
        else:
            print("\n📂 Select subfolder to save audio:")
            
            # List existing subdirectories
            subdirs = [d.name for d in Path(root_path).iterdir() if d.is_dir()]
            subdirs.sort()
            
            print(f"  1. {Path(root_path).name}/ (Root folder)")
            
            idx = 2
            for d in subdirs:
                print(f"  {idx}. {Path(root_path).name}/{d}")
                idx += 1
                
            create_idx = idx
            print(f"  {create_idx}. Create subfolder")
            
            prompt_text = f"\nWhere would you like to save this audio? (Write index, or leave empty for last used: '{last_used}' if available): "
            choice = input(prompt_text).strip()
            
            if not choice:
                if last_used:
                    chosen_subfolder = last_used
                else:
                    chosen_subfolder = ""
            elif choice.isdigit():
                c_idx = int(choice)
                if c_idx == 1:
                    chosen_subfolder = ""
                elif 1 < c_idx < create_idx:
                    chosen_subfolder = subdirs[c_idx - 2]
                elif c_idx == create_idx:
                    new_sub = input("Enter new folder name: ").strip()
                    if new_sub:
                        chosen_subfolder = new_sub
                        print(f"Created folder {Path(root_path).name}/{new_sub}")
                    else:
                        chosen_subfolder = ""
                else:
                    print("⚠️ Invalid choice. Using root folder.")
                    chosen_subfolder = ""
            else:
                print("⚠️ Invalid input. Using root folder.")
                chosen_subfolder = ""
                
        # 4. Create target path and update last used
        target_path = os.path.join(root_path, chosen_subfolder) if chosen_subfolder else root_path
        Path(target_path).mkdir(parents=True, exist_ok=True)
        
        if chosen_subfolder != "":
            self.data.setdefault("meta", {})["last-used-folder"] = chosen_subfolder
        elif "last-used-folder" in self.data.get("meta", {}):
            self.data["meta"]["last-used-folder"] = ""
        self.save_json()
        
        # 5. Add to JSON to keep track
        self.add_or_update_link(url, "audio")
        
        # 6. Download
        success, final_title = self.download_audio(url, title, custom_path=target_path)
        
        if success:
            display_folder = f"{Path(root_path).name}/{chosen_subfolder}" if chosen_subfolder else Path(root_path).name
            print(f"✅ Saved successfully in {display_folder}")
            # Mark as downloaded
            link_idx, _ = self.find_link(url, "audio")
            if link_idx is not None:
                self.data["audio"]["links"][link_idx]["is_downloaded"] = True
                self.data["audio"]["links"][link_idx]["title"] = final_title if final_title else title
                self.data["audio"]["links"][link_idx]["path"] = target_path
                self.save_json()

    def change_download_path(self):
        """Change the default download path"""
        current = self.get_download_path()
        print(f"\n📂 Current path: {current}")
        new_path = input(
            "Enter new download path (or press Enter to keep current): "
        ).strip()

        if new_path:
            self.data["meta"]["default-path"] = new_path
            self.save_json()
            Path(new_path).mkdir(parents=True, exist_ok=True)
            print(f"✅ Download path updated to: {new_path}")

    # ===== CLI-specific methods =====

    def list_links_cli(self, media_type):
        """List links for CLI mode (no menu, just output)"""
        links = self.data.get(media_type, {}).get("links", [])

        if not links:
            print(f"No {media_type} links found.")
            return

        print(f"\n{media_type.upper()} Links ({len(links)} total):")
        print("-" * 60)

        for i, item in enumerate(links, 1):
            status = "✅" if item.get("is_downloaded", False) else "⏳"
            title = item.get("title", "")

            if title:
                display_title = title if len(title) <= 50 else title[:50] + "..."
                print(f"{i}. {status} {display_title}")
            else:
                print(f"{i}. {status} {item['link']}")

    def add_link_cli(self, url, media_type):
        """Add link via CLI (non-interactive)"""
        if not url:
            print("❌ Error: No URL provided")
            sys.exit(1)

        self.add_or_update_link(url, media_type)
        print(f"✅ Added {media_type} link: {url}")
        self.save_json()


def main():
    """Main entry point"""
    # Force UTF-8 encoding for stdout to prevent crashes with emojis on Windows CMD
    if sys.stdout.encoding.lower() != 'utf-8':
        try:
            sys.stdout.reconfigure(encoding='utf-8')
        except AttributeError:
            pass

    try:
        # Parse command-line arguments
        parser = argparse.ArgumentParser(
            description="YTDawn - YouTube Audio/Video Downloader"
        )

        parser.add_argument(
            "-la", "--list-audio", action="store_true", help="List all audio links"
        )
        parser.add_argument(
            "-lv", "--list-video", action="store_true", help="List all video links"
        )
        parser.add_argument(
            "-da",
            "--download-audio",
            action="store_true",
            help="Download all pending audio files",
        )
        parser.add_argument(
            "-dv",
            "--download-video",
            action="store_true",
            help="Download all pending video files",
        )
        parser.add_argument(
            "-aa", "--add-audio", metavar="URL", help="Add an audio link"
        )
        parser.add_argument(
            "-av", "--add-video", metavar="URL", help="Add a video link"
        )
        
        # Positional arguments for direct download
        parser.add_argument(
            "url", nargs="?", help="Directly download a URL (prompts for subfolder)"
        )
        parser.add_argument(
            "-1", "--last", action="store_true", help="Download directly to last used folder"
        )

        args = parser.parse_args()

        # Check if yt-dlp is installed
        try:
            subprocess.run([sys.executable, "-m", "yt_dlp", "--version"], capture_output=True, check=True)
        except FileNotFoundError:
            print("\n❌ Error: yt-dlp is not installed!")
            print("\n📦 To install yt-dlp, run:")
            print("   pip install yt-dlp")
            print("\n   Or visit: https://github.com/yt-dlp/yt-dlp")
            sys.exit(1)
        except subprocess.CalledProcessError:
            pass  # yt-dlp exists but returned non-zero, that's ok

        app = YTDawn()

        # Handle CLI commands
        if args.list_audio:
            app.list_links_cli("audio")
        elif args.list_video:
            app.list_links_cli("video")
        elif args.download_audio:
            app.process_downloads("audio")
        elif args.download_video:
            app.process_downloads("video")
        elif args.add_audio:
            app.add_link_cli(args.add_audio, "audio")
        elif args.add_video:
            app.add_link_cli(args.add_video, "video")
        elif args.url:
            app.direct_download(args.url, use_last=args.last)
        else:
            # No arguments - launch interactive menu
            print("🚀 Starting YTDawn...")
            app.show_menu()

    except KeyboardInterrupt:
        # Handle Ctrl+C gracefully
        print("\n\n👋 Goodbye!")
        sys.exit(0)


if __name__ == "__main__":
    main()
