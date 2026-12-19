# Contributing to localclip

Thanks for helping. localclip is a client-side-only app: all processing happens in the browser.

## Ground rules

- **No uploads, no telemetry.** User media must never leave the device. PRs that add network calls for user data will be declined.
- Use **pnpm** only (not npm or yarn).
- Keep PRs small and focused. One change per PR.

## Setup

```bash
pnpm install
pnpm dev       # http://localhost:3066
```

Before opening a PR:

```bash
pnpm lint
pnpm test
pnpm build
```

## Project notes

- Next.js static export: no API routes, no `next/image` optimization.
- Browser-only APIs (WebCodecs, WebGPU, workers) belong in `"use client"` components or workers.
- `next.config.ts` aliases `sharp` and `onnxruntime-node`; keep the turbopack and webpack entries in sync when adding node-only dependencies.
- Third-party assets must tolerate COEP `credentialless` (see `vercel.json`).
- Engine logic (scoring, crop, captions) should have vitest coverage.

## Branches

Name branches `<type>/<short-kebab-description>`, using the same types as commit messages:

| Type | Use for | Example |
|---|---|---|
| `feat/` | new feature | `feat/caption-presets` |
| `fix/` | bug fix | `fix/export-audio-drift` |
| `refactor/` | no change to how the app behaves | `refactor/split-studio-screen` |
| `docs/` | docs only | `docs/readme-desktop` |
| `chore/`, `ci/` | tooling, dependencies, workflows | `ci/macos-build` |

Work on a multi-step plan uses the plan's name and milestone instead of a type, e.g. `desktop/d2-tauri-shell` for step D2 of [DESKTOP-PLAN.md](DESKTOP-PLAN.md).

- Lowercase letters, digits and hyphens only; keep names under about 40 characters.
- One branch per PR; delete the branch once it is merged.
- Do not push to `main` directly. Open a PR.

## Commits and PRs

- Use short, imperative commit messages, e.g. `fix: clamp crop at frame edge`.
- Describe what changed and how you tested it. Add a screenshot or clip for UI changes.
- Test in Chrome or Edge 113+ (WebCodecs is required).

## Reporting bugs

Use the issue templates. Include browser, OS, GPU, and video format. Do not attach private media.

## Security

See [SECURITY.md](SECURITY.md). Do not file vulnerabilities as public issues.

By contributing you agree your work is licensed under the [MIT License](LICENSE).
