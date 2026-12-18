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

## Commits and PRs

- Use short, imperative commit messages, e.g. `fix: clamp crop at frame edge`.
- Describe what changed and how you tested it. Add a screenshot or clip for UI changes.
- Test in Chrome or Edge 113+ (WebCodecs is required).

## Reporting bugs

Use the issue templates. Include browser, OS, GPU, and video format. Do not attach private media.

## Security

See [SECURITY.md](SECURITY.md). Do not file vulnerabilities as public issues.

By contributing you agree your work is licensed under the [MIT License](LICENSE).
