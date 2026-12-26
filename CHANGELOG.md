# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-27

First working release. Earlier 1.0.0 in package.json was never published;
the version was reset to 0.1.0 for the first real release.

### Added

- Single-URL downloads from any site yt-dlp supports, with an interactive
  quality picker (default: highest at or below 1080p) showing approximate sizes.
- Non-interactive flags for scripting: `-q/--quality`, `-a/--audio`,
  `--audio-format`, `--container`, `-o/--output`, `-y/--yes`, `--force`,
  `--verbose`, `--no-progress`.
- Video+audio merging and audio extraction/conversion via FFmpeg.
- Live progress (percent, speed, ETA), a distinct merge/convert phase,
  clean Ctrl+C (exit 130, `.part` kept for resume), final saved path printed.
- Commands: `media-dl <url>`, `media-dl info <url> [--json]`,
  `media-dl formats <url>`, `media-dl doctor`.
- Dependency gate before any network call, with per-OS install hints.
- Local test suite (unit + fake-runner integration + CLI smoke, no network)
  and a local CI gate (`pnpm run ci:local`).

### Changed

- Fixed typo'd paths/names (`infrastructure/`, `classifier`,
  `renderDependencyCheckerView`, `duration`), a broken import, and
  null-vs-zero semantics for file size and duration.
- Removed the hardcoded test URL; the CLI is the entry point.

### Security

- No shell execution, no arbitrary yt-dlp argument passthrough, and
  `--ignore-config` so a user `yt-dlp.conf` cannot inject flags.
- URLs are validated (http/https only, no embedded credentials) and passed
  after `--`.
