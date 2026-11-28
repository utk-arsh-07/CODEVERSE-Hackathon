# Frontend Integration Guide (`frontend` branch)

This branch adds the complete **AgentBreakr** frontend UI without modifying any backend, API, database, or shared contract files in `main`.

## Added / Updated Frontend Files
- `src/app/page.tsx` — Landing page (`/`) with hero, report preview, 4 evaluation categories, how it works, features, and FAQ
- `src/app/layout.tsx` — Root layout & metadata
- `src/app/globals.css` — Design tokens (warm off-white background, graphite sidebar, coral/orange accent) compatible with Tailwind v3
- `src/app/app/page.tsx` — Agent Workbench (`/app`) supporting demo agents, HTTP endpoint, OpenAI-compatible model, category toggles, and custom accuracy tests
- `src/app/app/run/[id]/page.tsx` — Run execution status page (`/app/run/[id]`)
- `src/app/reports/[publicId]/page.tsx` — Shareable evaluation report page (`/reports/[publicId]`)
- `src/app/demo/page.tsx` — Pre-generated sample report (`/demo`)
- `src/components/report/report-view.tsx` — Interactive report view with score ring, Recharts charts, performance summary, filters, expandable test evidence, copy URL, and JSON export
- `src/lib/frontend-types.ts` — Frontend TypeScript types (kept separate from `src/lib/contracts.ts` to avoid merge conflicts)
- `src/lib/fixtures.ts` — Pre-generated demo report fixture
- `src/lib/utils.ts` — Formatting & styling helpers

## Wiring to Backend (`main`)
1. Resolve the merge markers in `src/lib/contracts.ts` on `main`.
2. In `src/app/app/page.tsx` (`handleSubmit`), map the form payload to `CreateRunRequest` (`{ agent, suites, config }`) expected by `POST /api/runs` — which returns `{ ok: true, report }` synchronously, so you can route directly to `/reports/${data.report.publicId}` (or store `report` in session/state).
3. In `src/app/reports/[publicId]/page.tsx`, unwrap `{ ok: true, report }` from `GET /api/reports/[publicId]` and map `EvaluationReport` fields to `ReportView` (or align `src/lib/frontend-types.ts` with `src/lib/contracts.ts`).
