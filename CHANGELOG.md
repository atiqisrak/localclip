# Changelog

All notable changes are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Added
- Changelog page at `/changelog` (data in `src/lib/changelog.ts`; keep it in step with this file).
- Windows installer (NSIS) with a CPU whisper.cpp engine, built and smoke-tested in CI.
- macOS desktop app with native whisper.cpp transcription.
- Docs page, trim handles, editable transcript, WebGPU adapter check.
- Full landing page on the start screen: steps, reels carousel, hook scoring, features, privacy, FAQ.
- Mobile preview strip on the start screen.
- Open-source project files (contributing guide, code of conduct, security policy, CI, templates).

### Changed
- Shorter top bar on small screens.

### Fixed
- Split 2-up explains when it falls back to a single crop.

## [0.1.0]

### Added
- Local podcast-to-Reels clipper: Whisper transcription, hook scoring, face-tracked 9:16 crop, caption presets, MP4/SRT/JSON export.
