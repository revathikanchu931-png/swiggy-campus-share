# Performance and accessibility audit

The automated mobile Lighthouse check covers the public landing page and the signed-in student home page. It runs against a local production build, seeded SQLite data, the mock integrations, and the Playwright-managed Chromium browser; it needs no external API key.

## Latest measured run

Measured on 2026-12-17 with Lighthouse 13.8.0, Node.js 22.24.0, and Next.js 14.2.35. Scores are Lighthouse category scores out of 100.

| Route | Performance | Accessibility |
| --- | ---: | ---: |
| Landing `/` | 100 | 100 |
| Student home `/home` | 99 | 100 |

Both routes meet the project gate of 90 in each category. The full JSON reports and timestamped summary are written to `.tmp/lighthouse-landing.json`, `.tmp/lighthouse-home.json`, and `.tmp/lighthouse-summary.json`; `.tmp` is ignored because the reports are generated artifacts.

## Reproduce on Windows D:

From `D:\Swiggy Campus Share` in PowerShell:

```powershell
.\scripts\bootstrap-d.ps1
.\scripts\pnpm-d.cmd install
.\scripts\pnpm-d.cmd db:setup
.\scripts\pnpm-d.cmd build
.\scripts\pnpm-d.cmd audit:lighthouse
```

The audit creates a local signed-in session from the seeded student and starts the production server on port 3210. Override `LIGHTHOUSE_PORT` only if that port is occupied. The launcher pins the Node runtime, browser cache, Prisma engine, temporary files, and reports to this D: project.

## Limits

Lighthouse checks automated browser heuristics; a 100 score is not a full WCAG conformance certification. The audit covers two routes at one mobile viewport and does not replace manual keyboard, screen-reader, dark-mode, or assistive-technology checks across every state. Performance scores are local measurements and can vary with machine load and browser version. Real Swiggy services and production network conditions are outside this local audit.
