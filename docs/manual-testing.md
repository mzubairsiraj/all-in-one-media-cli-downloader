# Manual testing checklist (opt-in, never in CI)

Automated tests never touch the network. These checks use real yt-dlp/FFmpeg
and short, public, non-copyrighted test media only. Run them locally before a
release; on Windows they double as the Phase 5 validation checklist.

## Setup

- [ ] `media-dl doctor` shows yt-dlp and FFmpeg versions; system ready.
- [ ] `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm run ci:local` is green.
      (Never bare `pnpm ci` — that is pnpm's own clean-install command and runs no tests.)

## Downloads

- [ ] Interactive: `media-dl <url>` → picker defaults to highest ≤1080p, sizes shown,
      progress + merge phase shown, saved path printed, file plays with audio.
- [ ] Scripted video: `media-dl <url> -q 720 -y` → MP4 in `./downloads`.
- [ ] Audio only: `media-dl <url> --audio -y` → MP3; repeat with `--audio-format m4a`.
- [ ] Best + MKV: `media-dl <url> -q best --container mkv -y`.
- [ ] A second site (not YouTube) downloads successfully.
- [ ] VP9/Opus source with default MP4: either merges or fails with the
      "try --container mkv" message (no corrupt file).
- [ ] `--print after_move` + progress template behave on the installed yt-dlp
      version (progress shows, final path is correct).

## Edge cases

- [ ] Output folder with spaces: `-o "D:\My Videos\test"` (Windows) / `-o "my videos"` (Linux/macOS).
- [ ] Title with illegal filename characters (`: / ? * " < > |`) and a long/Urdu title:
      file is created with a safe name.
- [ ] Existing file: re-run without `--force` → "already exists" message, exit 1;
      with `--force` → overwritten.
- [ ] Ctrl+C mid-download: exit 130, no orphan yt-dlp/ffmpeg processes,
      `.part` file remains; re-run resumes/completes.
- [ ] Ctrl+C during analysis (before the picker): exits 130 promptly.
- [ ] Missing dependency: rename/hide yt-dlp (or set `MEDIA_DL_YTDLP_PATH` to a
      nonexistent path) → install hint, exit 2, no stack trace.
- [ ] Invalid URL, private video, unsupported site: friendly message, exit 1.
- [ ] PowerShell and cmd both run `media-dl --help` and a real download (Windows).
