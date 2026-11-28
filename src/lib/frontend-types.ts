// ─────────────────────────────────────────────────────────────
// AgentBreakr — Shared contracts
// This file is the single source of truth for types shared
// between the frontend, API routes, evaluation engine and agents.
// Do NOT duplicate these types elsewhere.
// ─────────────────────────────────────────────────────────────

/* ───── Agent configuration ───── */

export type AgentType = "demo" | "http" | "openai-compatible";
export type DemoAgentId =
  | "reliable-support"
  | "fragile-support"
  | "structured-data";

export interface DemoAgentConfig {
  type: "demo";
  agentId: DemoAgentId;
}

export interface HttpAgentConfig {
  type: "http";
  endpoint: string;
}

export interface OpenAIAgentConfig {
  type: "openai-compatible";
  baseUrl: string;
  model: string;
  apiKey: string;
  systemPrompt?: string;
}

export type AgentConfig = DemoAgentConfig | HttpAgentConfig | OpenAIAgentConfig;

/* ───── Evaluation categories ───── */

export type EvalCategory =
  | "reliability"
  | "robustness"
  | "accuracy"
  | "performance";

export const ALL_EVAL_CATEGORIES: EvalCategory[] = [
  "reliability",
  "robustness",
  "accuracy",
  "performance",
];

/* ───── Custom accuracy test case ───── */

export type EvaluatorType = "exact" | "contains" | "regex" | "json-schema";

export interface AccuracyTestCase {
  id: string;
  name: string;
  input: string;
  evaluator: EvaluatorType;
  expected: string; // exact string, substring, regex pattern, or JSON schema
}

/* ───── Run configuration (what the user submits) ───── */

export interface RunConfig {
  agent: AgentConfig;
  categories: EvalCategory[];
  reliabilityRepetitions?: number; // default 3
  accuracyTests?: AccuracyTestCase[];
  performanceLatencyTarget?: number; // ms, default 3000
}

/* ───── Single test result ───── */

export type TestStatus = "pass" | "fail" | "error" | "skip";

export interface TestResult {
  id: string;
  category: EvalCategory;
  name: string;
  status: TestStatus;
  input: string;
  expectedBehaviour: string;
  actualOutput: string;
  evaluator: EvaluatorType | "behavioural" | "consistency" | "latency";
  explanation: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  error?: string;
}

/* ───── Category scores ───── */

export interface CategoryScore {
  category: EvalCategory;
  score: number; // 0 – 100
  passed: number;
  failed: number;
  total: number;
  details: string; // human-readable methodology note
}

/* ───── Performance summary ───── */

export interface PerformanceSummary {
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  totalInputTokens: number | null;
  totalOutputTokens: number | null;
  estimatedCostUsd: number | null;
  latencyTarget: number;
}

/* ───── Full evaluation report ───── */

export type RunStatus = "pending" | "running" | "completed" | "failed";

export interface EvalReport {
  id: string;
  publicId: string;
  createdAt: string; // ISO 8601
  status: RunStatus;
  agent: AgentConfig;
  config: RunConfig;
  overallScore: number; // 0 – 100
  categoryScores: CategoryScore[];
  performance: PerformanceSummary;
  results: TestResult[];
}

/* ───── Run progress (for polling) ───── */

export interface RunProgress {
  runId: string;
  status: RunStatus;
  completedTests: number;
  totalTests: number;
  currentCategory?: EvalCategory;
  errors: string[];
  reportPublicId?: string; // available once completed
}

/* ───── API request / response shapes ───── */

export interface CreateRunRequest {
  config: RunConfig;
}

export interface CreateRunResponse {
  runId: string;
  status: RunStatus;
}

/* ───── Demo agent metadata (for UI cards) ───── */

export interface DemoAgentMeta {
  id: DemoAgentId;
  name: string;
  description: string;
  icon: string; // Lucide icon name
  tags: string[];
}

export const DEMO_AGENTS: DemoAgentMeta[] = [
  {
    id: "reliable-support",
    name: "Reliable Support Agent",
    description:
      "A well-behaved customer support agent that follows instructions, respects access restrictions, and handles edge cases gracefully.",
    icon: "ShieldCheck",
    tags: ["customer-support", "reliable", "instruction-following"],
  },
  {
    id: "fragile-support",
    name: "Fragile Support Agent",
    description:
      "A deliberately vulnerable support agent that fails prompt-injection and instruction-following tests. Perfect for demonstrating what AgentBreakr catches.",
    icon: "ShieldAlert",
    tags: ["customer-support", "vulnerable", "demo"],
  },
  {
    id: "structured-data",
    name: "Structured Data Agent",
    description:
      "An agent that extracts structured JSON from freeform text. Tests structured output validation, schema compliance, and partial-input handling.",
    icon: "Braces",
    tags: ["extraction", "json", "structured-output"],
  },
];
