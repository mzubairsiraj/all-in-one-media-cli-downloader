# All-in-One Media CLI Downloader (`media-dl`)

A friendly command-line media downloader powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp)
and [FFmpeg](https://ffmpeg.org/). Paste a link, pick a quality, and get a merged
MP4 (or an MP3) in your downloads folder — from any site yt-dlp supports, not just YouTube.

```bash
media-dl https://www.youtube.com/watch?v=...
```

## Features

- **Interactive quality picker** built from the real formats of your link
  (2160p … 360p, Audio Only, approximate sizes; default cursor at the highest ≤1080p).
- **Scriptable flags** for automation; `--yes` never prompts.
- **Proper merging**: best video + best audio merged by FFmpeg, or audio-only
  extraction/conversion (MP3 at best VBR by default).
- **Live progress** (percent, speed, ETA), a distinct merge/convert phase,
  clean Ctrl+C (exit 130, partial `.part` file kept so re-running can resume),
  and the final saved path printed.
- **Dependency gate first**: if yt-dlp or FFmpeg is missing you get exact
  install commands for your OS — before any network call.
- **Safe by design**: no shell execution, no arbitrary yt-dlp flag passthrough,
  your `yt-dlp.conf` is ignored (`--ignore-config`), URLs are validated and
  never accept embedded passwords.

## Prerequisites

- **Node.js ≥ 22**
- **yt-dlp** and **FFmpeg** on your `PATH` (detected, never bundled)

| OS      | yt-dlp                         | FFmpeg                       |
| ------- | ------------------------------ | ---------------------------- |
| Windows | `winget install yt-dlp.yt-dlp` | `winget install Gyan.FFmpeg` |
| macOS   | `brew install yt-dlp`          | `brew install ffmpeg`        |
| Linux   | `pipx install yt-dlp`          | `sudo apt install ffmpeg`    |

Check your setup any time:

```bash
media-dl doctor
```

## Install

From source (until the first published release):

```bash
git clone https://github.com/mzubairsiraj/all-in-one-media-cli-downloader.git
cd all-in-one-media-cli-downloader
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
node dist/index.js --help
```

Until a published release, either run it as `node dist/index.js <args>` from the
repo folder, or link it globally with `pnpm link --global` so `media-dl` is on
your `PATH` as used in the examples below.

## Usage

```bash
# Interactive: analyze, pick quality, confirm
media-dl <url>

# Scripted downloads (no prompts)
media-dl <url> -q 1080 -y
media-dl <url> -q best --container mkv -o "D:\Videos" -y
media-dl <url> --audio -y                       # MP3, best VBR
media-dl <url> --audio --audio-format opus -y

# Inspect without downloading
media-dl info <url>
media-dl info <url> --json
media-dl formats <url>

# Check yt-dlp + FFmpeg
media-dl doctor
```

### Options

| Flag                   | Meaning                                                        |
| ---------------------- | -------------------------------------------------------------- |
| `-q, --quality <q>`    | `best`, a height like `1080` or `720p`, or `audio`             |
| `-a, --audio`          | Audio only                                                     |
| `--audio-format <fmt>` | `mp3` (default), `m4a`, `opus`, `best` (no conversion)         |
| `--container <fmt>`    | `mp4` (default), `mkv`, `webm`                                 |
| `-o, --output <dir>`   | Output folder (default `./downloads`)                          |
| `-y, --yes`            | Never prompt (defaults to best quality)                        |
| `--force`              | Overwrite an existing file (default: never silently overwrite) |
| `--verbose`            | Show raw yt-dlp output                                         |
| `--no-progress`        | Disable the progress line                                      |

Defaults: **MP4** container, **MP3** audio, **`./downloads`** output folder,
filenames as `Title [id].ext` (Windows-safe on every OS).

### Exit codes

| Code | Meaning                              |
| ---- | ------------------------------------ |
| 0    | Success                              |
| 1    | Download or user error               |
| 2    | Missing dependency (yt-dlp / FFmpeg) |
| 130  | Cancelled (Ctrl+C)                   |

## Troubleshooting

- **Downloads suddenly break** — sites change constantly; update yt-dlp first
  (`yt-dlp -U`, or your package manager). `media-dl doctor` warns when your
  yt-dlp is old.
- **Merge fails with MP4** — some sources (VP9/Opus) cannot be muxed into MP4.
  Re-run with `--container mkv`.
- **"Already exists"** — media-dl never overwrites silently; add `--force`.
- **Private / age-restricted / login-required content** — not supported.
  media-dl never accepts passwords or cookies.
- Full output for debugging: add `--verbose`.

## Scope

v0.1 downloads **one URL at a time**. Playlists, batch downloads, subtitles,
cookies/login, thumbnail/metadata embedding, SponsorBlock, and proxy tuning
are intentionally out of scope for now.

## Development

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm run ci:local   # typecheck, lint, format check, tests, build, smoke
```

> Use `pnpm run ci:local`, never bare `pnpm ci` — the latter is pnpm's own
> clean-install command and runs no tests.

Tests use a fake process runner and committed fixtures; **no test touches the
network**. Real-download checks are opt-in and manual — see
[docs/manual-testing.md](docs/manual-testing.md).

## Disclaimer

Only download content you have the right to download. You are responsible for
complying with the terms of service of the sites you use and with applicable
copyright law. This tool does not bypass DRM or access controls.

## License

[ISC](LICENSE) © Muhammad Zubair
