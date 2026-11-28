# AgentBreakr — Project Brief & Shared Engineering Specification

## Product Overview
**AgentBreakr** helps developers stress-test AI agents before production. Users can select a built-in demo, connect an HTTP endpoint, or configure an OpenAI-compatible model. They run evaluation suites and receive an evidence-backed report showing reliability, robustness, accuracy, latency, and token usage.

## Tech Stack
- **Framework**: Next.js (App Router), TypeScript
- **Styling & UI**: Tailwind CSS, shadcn/ui, Recharts
- **Validation**: Zod
- **Database**: Supabase PostgreSQL (Server-side access with secret service role key + Row Level Security)
- **Deployment**: Vercel

## Core Features
- **Three built-in demo agents** working out-of-the-box without external API keys.
- **HTTP endpoint integration** for custom hosted agents.
- **Configured OpenAI-compatible model agent** supporting runtime user-provided API keys and base URLs.
- **Evaluation Suites**: Reliability, Robustness, Accuracy, and Performance tests.
- **Real Execution Results & Evidence**: Prompt, response, latency, token metrics, pass/fail assertions, and failure evidence.
- **Scoring**: Overall score (0–100), letter grade / status, and per-category scores.
- **Report Persistence & Public Shareable URLs**: Stored in Supabase PostgreSQL as JSONB with unpredictable public IDs.
- **Pre-generated Sample Report**: Available immediately via `/api/demo-report` and as a fallback even when Supabase is unconfigured.
- **Zero-Auth Hackathon MVP**: No login required to run evaluations or view shared reports.

---

## Shared Architecture & Developer Boundaries

### 1. Shared TypeScript Contract (`src/lib/contracts.ts`)
All developers and modules must import core types and Zod schemas from `src/lib/contracts.ts`:
- **Agent Kinds (`AgentKind`)**: `'demo' | 'http' | 'model'`
  - `DemoAgentConfig`: Selects one of the 3 built-in deterministic/simulated demo agents (`support-bot-v1`, `rag-analyst-v2`, `FragileCoder-alpha`).
  - `HttpAgentConfig`: Connects to an external HTTP/HTTPS JSON endpoint with optional custom headers/auth token (sanitized before persistence).
  - `ModelAgentConfig`: Connects to an OpenAI-compatible chat completions endpoint (`baseUrl`, `apiKey`, `model`, `systemPrompt`, `temperature`).
- **Evaluation Suites (`SuiteCategory`)**: `'reliability' | 'robustness' | 'accuracy' | 'performance'`
- **Execution & Metrics**: `TestCase`, `AgentExecutionRequest`, `AgentExecutionResponse`, `TokenUsage`, `TestEvidence`, `TestCaseResult`.
- **Report Structure (`EvaluationReport`)**:
  - `id` (internal UUID), `publicId` (unpredictable URL-safe share ID), `createdAt`
  - `sanitizedAgent` (`SanitizedAgentInfo` — guaranteed free of API keys, bearer tokens, or secret headers)
  - `runConfig`, `overallScore`, `categoryScores`, `summaryMetrics`, `results` (`TestCaseResult[]`), `persistence` (`ReportPersistenceState`)

### 2. Backend API Endpoints
- **`POST /api/runs`**
  - Validates `CreateRunRequest` payload with Zod.
  - Enforces SSRF protection on custom URLs and limits concurrency (default max 3 simultaneous requests), test counts, payload sizes, and timeouts.
  - Executes the evaluation pipeline across selected suites.
  - Strips all secrets/credentials and persists the report to Supabase (if configured; otherwise falls back gracefully to local non-persistent or in-memory caching with `persistence.persisted = false` and a clear warning).
  - Returns `CreateRunResponse` containing the complete `EvaluationReport`.
- **`GET /api/reports/[publicId]`**
  - Retrieves a stored public report by `publicId` from Supabase (or in-memory session cache / demo report if matching).
- **`GET /api/demo-report`**
  - Serves a rich, pre-generated sample `EvaluationReport` with realistic evidence across reliability, robustness, accuracy, and performance suites.
- **`GET /api/health`**
  - Returns application health status, runtime limits, and whether Supabase persistence is configured.

### 3. Security Guardrails
- **Zero Credential Persistence**: Never store, log, or return model API keys, bearer tokens, or custom HTTP auth headers in reports or server logs.
- **SSRF Protection**: Restrict HTTP agent and custom model base URLs to `http:` / `https:`. Block `localhost`, loopback (`127.0.0.0/8`, `::1`), private RFC1918 IPv4 ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local/cloud metadata (`169.254.0.0/16`, `metadata.google.internal`, etc.), and internal hostnames.
- **No Arbitrary Redirects**: External fetch requests must use `redirect: 'error'` (or manual validation) so an external endpoint cannot redirect into internal network addresses.
- **Resource Limits**: Enforce request body size limits, response byte limits (64 KB), per-test timeouts (default 15s, max 30s), max concurrency (default 3, max 5), and max tests per run (max 32).

### 4. Integration Points for Person 3 (Evaluation Engine & Agent Runners)
- The backend orchestrator (`src/lib/engine/orchestrator.ts`) imports agent execution and test suite definitions from `src/lib/engine/provider.ts`.
- Until Person 3's final modules are merged, `src/lib/engine/stubs.ts` provides clearly marked, working typed development stubs for the 3 built-in demo agents, HTTP endpoint execution, OpenAI-compatible model execution, and the 4 evaluation test suites.
