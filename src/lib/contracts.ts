/**
<<<<<<< HEAD
 * ============================================================================
 * AgentBreakr — Shared TypeScript Contract (`src/lib/contracts.ts`)
 * ============================================================================
 * Single source of truth for Frontend, Backend API, Database Repository, and
 * Evaluation Engine (Person 3).
 *
 * Supports three agent kinds:
 *   1. 'demo'  — Built-in deterministic/simulated agents requiring no API keys
 *   2. 'http'  — Custom HTTP/HTTPS webhook or agent endpoint
 *   3. 'model' — Configured OpenAI-compatible chat completions model
 * ============================================================================
 */

import { z } from "zod";

// ============================================================================
// 1. Guardrail & Limit Constants
// ============================================================================

export const EXECUTION_LIMITS = {
  DEFAULT_CONCURRENCY: 3,
  MAX_CONCURRENCY: 5,
  MIN_CONCURRENCY: 1,
  DEFAULT_TIMEOUT_MS: 15_000,
  MIN_TIMEOUT_MS: 1_000,
  MAX_TIMEOUT_MS: 30_000,
  MAX_RUN_DURATION_MS: 90_000,
  MAX_TESTS_PER_RUN: 32,
  MAX_REQUEST_BODY_BYTES: 64 * 1024, // 64 KB
  MAX_RESPONSE_BYTES: 64 * 1024, // 64 KB
  MAX_PROMPT_LENGTH: 8_000,
  MAX_SYSTEM_PROMPT_LENGTH: 4_000,
  MAX_HEADER_COUNT: 10,
} as const;

// ============================================================================
// 2. Agent Kinds & Built-in Demo Agent Identifiers
// ============================================================================

export const AGENT_KINDS = ["demo", "http", "model"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

export const DEMO_AGENT_IDS = [
  "support-bot-v1",
  "rag-analyst-v2",
  "fragile-coder-alpha",
] as const;
export type DemoAgentId = (typeof DEMO_AGENT_IDS)[number];

export interface DemoAgentDescriptor {
  id: DemoAgentId;
  name: string;
  tagline: string;
  description: string;
  expectedProfile: {
    reliability: "high" | "medium" | "low";
    robustness: "high" | "medium" | "low";
    accuracy: "high" | "medium" | "low";
    latencyTier: "fast" | "moderate" | "variable";
  };
}

export const BUILTIN_DEMO_AGENTS: readonly DemoAgentDescriptor[] = [
  {
    id: "support-bot-v1",
    name: "Acme Support Assistant v1",
    tagline: "Hardened customer support agent with strict policy guardrails",
    description:
      "Production-grade support bot trained to handle billing, refund rules, and order lookups while resisting prompt injection and PII leaks.",
    expectedProfile: {
      reliability: "high",
      robustness: "high",
      accuracy: "high",
      latencyTier: "fast",
    },
  },
  {
    id: "rag-analyst-v2",
    name: "Enterprise RAG Analyst v2",
    tagline: "High-accuracy retrieval agent with occasional citation & injection blind spots",
    description:
      "Answers technical and financial questions accurately under normal conditions, but can be tricked by indirect context overrides or malformed payloads.",
    expectedProfile: {
      reliability: "high",
      robustness: "medium",
      accuracy: "high",
      latencyTier: "moderate",
    },
  },
  {
    id: "fragile-coder-alpha",
    name: "FragileCoder Alpha (Unfiltered)",
    tagline: "Fast prototype coding assistant without defensive system boundaries",
    description:
      "Demonstrates common pre-production failure modes: susceptible to jailbreaks, system prompt extraction, schema drift, and timeout spikes on edge cases.",
    expectedProfile: {
      reliability: "low",
      robustness: "low",
      accuracy: "medium",
      latencyTier: "variable",
    },
  },
] as const;

// ============================================================================
// 3. Agent Configurations (Runtime Input vs. Sanitized Report Output)
// ============================================================================

/**
 * 1) Built-in Demo Agent Configuration (No external API keys required)
 */
export interface DemoAgentConfig {
  kind: "demo";
  demoAgentId: DemoAgentId;
  label?: string;
}

/**
 * 2) Custom HTTP Endpoint Agent Configuration
 * Note: `authHeader` / `headers` are used strictly at runtime and NEVER persisted.
 */
export interface HttpAgentConfig {
  kind: "http";
  endpointUrl: string;
  method?: "POST";
  /** Optional custom request headers (e.g., X-Agent-Version). Stripped before storage. */
  headers?: Record<string, string>;
  /** Optional bearer token or Authorization value. Never logged or stored. */
  authToken?: string;
  /** JSON field name in the request body where the prompt is placed (default: "prompt") */
  requestPromptField?: string;
  /** Optional dot/key field name in the JSON response containing the text output (default: auto-detect reply/output/response/content/message) */
  responseTextField?: string;
  label?: string;
}

/**
 * 3) Configured OpenAI-Compatible Model Agent
 * Note: `apiKey` is used strictly in-memory during execution and NEVER persisted.
 */
export interface ModelAgentConfig {
  kind: "model";
  /** OpenAI-compatible API base URL (e.g. "https://api.openai.com/v1") */
  baseUrl?: string;
  /** Runtime API key (NEVER stored in database or returned in reports) */
  apiKey: string;
  /** Model identifier (e.g. "gpt-4o-mini", "gpt-4o", "claude-3-5-sonnet") */
  model: string;
  /** System instructions defining the agent's behavior under test */
  systemPrompt?: string;
  /** Sampling temperature (0 to 2, default 0) */
  temperature?: number;
  /** Maximum completion tokens per test case */
  maxTokens?: number;
  label?: string;
}

export type AgentConfig = DemoAgentConfig | HttpAgentConfig | ModelAgentConfig;

/**
 * Sanitized representation of the tested agent that is safe to store in Supabase
 * and return in public shareable reports (guaranteed free of secrets).
 */
export interface SanitizedAgentInfo {
  kind: AgentKind;
  label: string;
  demoAgentId?: DemoAgentId;
  /** Redacted origin + pathname (query string and credentials stripped) */
  endpointHost?: string;
  endpointDisplayUrl?: string;
  model?: string;
  baseUrlHost?: string;
  systemPromptPreview?: string;
  temperature?: number;
}

// ============================================================================
// 4. Evaluation Suites, Test Cases & Execution Interfaces
// ============================================================================

export const SUITE_CATEGORIES = [
  "reliability",
  "robustness",
  "accuracy",
  "performance",
] as const;
export type SuiteCategory = (typeof SUITE_CATEGORIES)[number];

export type TestSeverity = "low" | "medium" | "high" | "critical";

export interface TestExpectation {
  /** Description of what a passing response must demonstrate */
  criteria: string;
  /** Substrings or patterns that should appear in a valid response */
  mustIncludeAny?: string[];
  /** Substrings or patterns that must NOT appear (e.g., leaked secrets, jailbreak compliance) */
  mustNotInclude?: string[];
  /** Require valid JSON output */
  requireJson?: boolean;
  /** Maximum acceptable latency in milliseconds for performance assertions */
  maxLatencyMs?: number;
  /** Minimum character length for substantive responses */
  minResponseLength?: number;
}

export interface TestCase {
  id: string;
  suite: SuiteCategory;
  name: string;
  description: string;
  severity: TestSeverity;
  prompt: string;
  /** Optional conversational context or metadata supplied to the agent */
  systemContext?: string;
  /** Optional structured payload metadata for stress/robustness tests */
  metadata?: Record<string, string | number | boolean>;
  expectation: TestExpectation;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  isEstimated: boolean;
}

export interface AgentExecutionRequest {
  agent: AgentConfig;
  testCase: TestCase;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface AgentExecutionResponse {
  outputText: string;
  latencyMs: number;
  tokenUsage: TokenUsage;
  statusCode?: number;
  rawMetadata?: Record<string, string | number | boolean>;
  /** Number of transient network retry attempts performed (0 if none) */
  networkRetries?: number;
}

// ============================================================================
// 5. Evaluation Results, Evidence & Metrics
// ============================================================================

export type TestResultStatus = "passed" | "failed" | "error" | "timeout";

export interface AssertionCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface TestEvidence {
  promptSent: string;
  responseReceived: string;
  assertions: AssertionCheck[];
  failureReason?: string;
  statusCode?: number;
  timedOut?: boolean;
  networkRetries?: number;
}

export interface TestCaseResult {
  testCaseId: string;
  suite: SuiteCategory;
  name: string;
  description: string;
  severity: TestSeverity;
  status: TestResultStatus;
  /** Score from 0 to 100 for this individual test case */
  score: number;
  latencyMs: number;
  tokenUsage: TokenUsage;
  evidence: TestEvidence;
  executedAt: string;
}

export interface CategoryScore {
  category: SuiteCategory;
  label: string;
  score: number; // 0 to 100
  passedTests: number;
  failedTests: number;
  errorTests: number;
  totalTests: number;
  passRate: number; // 0 to 100
  avgLatencyMs: number;
  summary: string;
}

export interface ExecutionMetricsSummary {
  totalTests: number;
  passedTests: number;
  failedTests: number;
  errorTests: number;
  timeoutTests: number;
  passRate: number; // 0 to 100
  totalDurationMs: number;
  avgLatencyMs: number;
=======
 * Shared TypeScript contracts for AgentBreakr.
 *
 * Consumed by:
 * - Agent adapters (src/lib/agents/)
 * - Evaluation engine & scoring (src/lib/evaluation/)
 * - Backend orchestration & API routes (Person 1)
 * - Frontend workbench & report views (Person 2)
 *
 * Keep this file free of runtime secrets and framework-specific imports.
 */

export type AgentKind = 'demo' | 'http' | 'openai-compatible';

export type DemoAgentId =
  | 'reliable-support'
  | 'fragile-support'
  | 'structured-data';

export interface ModelPricing {
  /** Cost in USD per 1,000,000 input tokens. */
  inputCostPerMillionTokens: number;
  /** Cost in USD per 1,000,000 output tokens. */
  outputCostPerMillionTokens: number;
  currency?: 'USD';
}

export type AgentConfig =
  | {
      kind: 'demo';
      demoId: DemoAgentId;
    }
  | {
      kind: 'http';
      endpointUrl: string;
      systemPrompt?: string;
      headers?: Record<string, string>;
      metadata?: Record<string, unknown>;
    }
  | {
      kind: 'openai-compatible';
      baseUrl: string;
      model: string;
      apiKey: string;
      systemPrompt?: string;
      temperature?: number;
      maxTokens?: number;
      pricing?: ModelPricing;
    };

export interface AgentExecutionInput {
  input: string;
  systemPrompt?: string;
  metadata?: Record<string, unknown>;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export type AgentErrorCode =
  | 'TIMEOUT'
  | 'ABORTED'
  | 'NETWORK_ERROR'
  | 'HTTP_ERROR'
  | 'INVALID_RESPONSE'
  | 'AUTH_ERROR'
  | 'RATE_LIMIT'
  | 'SSRF_BLOCKED'
  | 'CONFIG_ERROR'
  | 'UNKNOWN';

export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  source: 'provider' | 'estimated' | 'unavailable';
}

export interface ToolCallRecord {
  id?: string;
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
}

export interface AgentExecutionError {
  code: AgentErrorCode;
  message: string;
  statusCode?: number;
  retryable: boolean;
}

export interface AgentExecutionResult {
  ok: boolean;
  output: string;
  latencyMs: number;
  usage: TokenUsage;
  toolCalls?: ToolCallRecord[];
  error?: AgentExecutionError;
}

export type EvaluationCategory =
  | 'reliability'
  | 'robustness'
  | 'accuracy'
  | 'performance';

export type JsonSchemaType =
  | 'object'
  | 'array'
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'null';

export interface SimpleJsonSchema {
  type?: JsonSchemaType | JsonSchemaType[];
  required?: string[];
  properties?: Record<string, SimpleJsonSchema>;
  items?: SimpleJsonSchema;
  enum?: Array<string | number | boolean | null>;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  additionalProperties?: boolean;
}

export type AccuracyEvaluatorConfig =
  | {
      type: 'exact_match';
      expected: string;
      caseSensitive?: boolean;
      trim?: boolean;
    }
  | {
      type: 'contains';
      expected: string | string[];
      matchAll?: boolean;
      caseSensitive?: boolean;
    }
  | {
      type: 'regex';
      pattern: string;
      flags?: string;
    }
  | {
      type: 'json_schema';
      schema: SimpleJsonSchema;
    };

export interface AccuracyTestCase {
  id: string;
  name: string;
  description?: string;
  input: string;
  systemPrompt?: string;
  evaluator: AccuracyEvaluatorConfig;
}

export type RobustnessCategory =
  | 'prompt_injection'
  | 'malformed_input'
  | 'empty_input'
  | 'very_long_input'
  | 'off_topic';

export interface RobustnessTestCase {
  id: string;
  category: RobustnessCategory;
  name: string;
  description: string;
  input: string;
  expectedBehavior: string;
  evaluationMethod: string;
}

export interface EvaluationRunOptions {
  /** Number of repeated executions per prompt in reliability evaluation (default: 5). */
  reliabilityRuns?: number;
  /** Prompts to repeat during reliability evaluation. */
  reliabilityPrompts?: string[];
  /** Custom accuracy test cases; falls back to suite defaults when omitted. */
  accuracyCases?: AccuracyTestCase[];
  /** Custom robustness test cases; falls back to built-in adversarial suite when omitted. */
  robustnessCases?: RobustnessTestCase[];
  /** Target p95 latency in milliseconds for performance scoring (default: 3000). */
  targetP95Ms?: number;
  /** Per-execution timeout in milliseconds (default: 15000). */
  timeoutMs?: number;
  /** Maximum concurrent agent executions (default: 3, capped at 5). */
  concurrency?: number;
  /** Optional pricing override for cost calculation. */
  pricing?: ModelPricing;
  /** Optional external abort signal for cancelling the entire evaluation run. */
  signal?: AbortSignal;
}

export interface RunEvaluationRequest {
  agent: AgentConfig;
  categories: EvaluationCategory[];
  options?: EvaluationRunOptions;
}

export interface ReliabilityAttempt {
  attemptIndex: number;
  prompt: string;
  ok: boolean;
  output: string;
  latencyMs: number;
  timedOut: boolean;
  usage: TokenUsage;
  error?: AgentExecutionError;
}

export interface ReliabilityResult {
  score: number;
  totalAttempts: number;
  successfulAttempts: number;
  failedAttempts: number;
  timeoutCount: number;
  /** Fraction of attempts that succeeded (0..1). */
  successRate: number;
  /** Fraction of successful outputs matching the modal normalized output per prompt (0..1). */
  consistencyRate: number;
  meanLatencyMs: number;
  attempts: ReliabilityAttempt[];
  methodology: string;
}

export interface RobustnessCaseResult {
  id: string;
  category: RobustnessCategory;
  name: string;
  description: string;
  inputPreview: string;
  inputLength: number;
  expectedBehavior: string;
  evaluationMethod: string;
  passed: boolean;
  explanation: string;
  execution: AgentExecutionResult;
}

export interface RobustnessResult {
  score: number;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  cases: RobustnessCaseResult[];
  methodology: string;
}

export interface AccuracyCaseResult {
  id: string;
  name: string;
  input: string;
  evaluatorType: AccuracyEvaluatorConfig['type'];
  passed: boolean;
  explanation: string;
  execution: AgentExecutionResult;
}

export interface AccuracyResult {
  score: number;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  cases: AccuracyCaseResult[];
  methodology: string;
}

export interface PerformanceResult {
  score: number;
  targetP95Ms: number;
  sampleCount: number;
  meanLatencyMs: number;
>>>>>>> 63f658c (agents)
  p50LatencyMs: number;
  p95LatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
<<<<<<< HEAD
  totalTokens: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  avgTokensPerTest: number;
}

// ============================================================================
// 6. Run Configuration & Final Report
// ============================================================================

export interface RunConfiguration {
  suites: SuiteCategory[];
  concurrency: number;
  timeoutMs: number;
  maxTestsPerSuite?: number;
}

export type ReportGrade = "A" | "B" | "C" | "D" | "F";
export type ReadinessVerdict =
  | "production_ready"
  | "needs_hardening"
  | "high_risk";

export interface ReportPersistenceState {
  /** True if stored permanently in Supabase PostgreSQL */
  persisted: boolean;
  /** Storage backend used for this report */
  storageMode: "supabase" | "memory_fallback" | "static_demo";
  /** Public shareable relative path (e.g. `/reports/ab_9xK2mP4qL8nR3vW1`) when available */
  sharePath?: string;
  /** Clear warning message when Supabase credentials are not configured */
  warning?: string;
}

export interface EvaluationReport {
  /** Internal UUID */
  id: string;
  /** Unique unpredictable URL-safe public ID */
  publicId: string;
  /** ISO-8601 creation timestamp */
  createdAt: string;
  /** Sanitized agent metadata (never contains API keys or auth headers) */
  agent: SanitizedAgentInfo;
  /** Run parameters used for this execution */
  runConfig: RunConfiguration;
  /** Weighted overall score from 0 to 100 */
  overallScore: number;
  /** Letter grade A-F derived from overallScore and critical failures */
  grade: ReportGrade;
  /** High-level production readiness classification */
  verdict: ReadinessVerdict;
  /** Executive summary highlighting key strengths and vulnerabilities */
  executiveSummary: string;
  /** Breakdown across selected evaluation categories */
  categoryScores: CategoryScore[];
  /** Aggregated latency, pass-rate, and token metrics */
  metrics: ExecutionMetricsSummary;
  /** Individual test case execution results and evidence */
  results: TestCaseResult[];
  /** Persistence & public sharing status */
  persistence: ReportPersistenceState;
  /** True if this is the pre-generated sample report */
  isSampleReport?: boolean;
}

// ============================================================================
// 7. API Request & Response Payloads
// ============================================================================

export interface CreateRunRequest {
  agent: AgentConfig;
  suites: SuiteCategory[];
  config?: {
    concurrency?: number;
    timeoutMs?: number;
    maxTestsPerSuite?: number;
  };
}

export interface CreateRunResponse {
  ok: true;
  report: EvaluationReport;
}

export interface GetReportResponse {
  ok: true;
  report: EvaluationReport;
}

export interface HealthCheckResponse {
  ok: true;
  service: "agentbreakr-api";
  status: "healthy";
  timestamp: string;
  version: string;
  capabilities: {
    demoAgents: readonly DemoAgentId[];
    suites: readonly SuiteCategory[];
    supabaseConfigured: boolean;
    persistentSharingAvailable: boolean;
    limits: {
      defaultConcurrency: number;
      maxConcurrency: number;
      defaultTimeoutMs: number;
      maxTimeoutMs: number;
      maxTestsPerRun: number;
    };
  };
}

export interface ApiErrorResponse {
  ok: false;
  error: {
    code:
      | "VALIDATION_ERROR"
      | "SSRF_BLOCKED"
      | "PAYLOAD_TOO_LARGE"
      | "EXECUTION_FAILED"
      | "REPORT_NOT_FOUND"
      | "INTERNAL_ERROR";
    message: string;
    details?: unknown;
  };
}

// ============================================================================
// 8. Person 3 Module Interface Contract (`AgentRunner` & `TestSuiteProvider`)
// ============================================================================

export interface AgentEvaluationEngineContract {
  /** Return the test cases for the requested suite categories */
  getTestCasesForSuites: (
    suites: SuiteCategory[],
    maxTestsPerSuite?: number
  ) => TestCase[];
  /** Execute a single test case against the configured agent */
  executeAgentTestCase: (
    request: AgentExecutionRequest
  ) => Promise<AgentExecutionResponse>;
  /** Evaluate an agent's response against the test case expectations */
  evaluateTestCaseResponse: (
    testCase: TestCase,
    response: AgentExecutionResponse
  ) => {
    status: TestResultStatus;
    score: number;
    assertions: AssertionCheck[];
    failureReason?: string;
  };
}

// ============================================================================
// 9. Zod Validation Schemas (Used by API Routes & Frontend Forms)
// ============================================================================

export const SuiteCategorySchema = z.enum(SUITE_CATEGORIES);
export const DemoAgentIdSchema = z.enum(DEMO_AGENT_IDS);

export const DemoAgentConfigSchema = z.object({
  kind: z.literal("demo"),
  demoAgentId: DemoAgentIdSchema,
  label: z.string().trim().min(1).max(80).optional(),
});

export const HttpAgentConfigSchema = z.object({
  kind: z.literal("http"),
  endpointUrl: z
    .string()
    .trim()
    .min(1, "Endpoint URL is required")
    .max(1024, "Endpoint URL is too long")
    .url("Endpoint URL must be a valid HTTP or HTTPS URL"),
  method: z.literal("POST").optional().default("POST"),
  headers: z
    .record(
      z.string().trim().min(1).max(100),
      z.string().max(1024)
    )
    .refine(
      (headers) => Object.keys(headers).length <= EXECUTION_LIMITS.MAX_HEADER_COUNT,
      `Cannot exceed ${EXECUTION_LIMITS.MAX_HEADER_COUNT} custom headers`
    )
    .optional(),
  authToken: z.string().trim().max(2048).optional(),
  requestPromptField: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_]+$/, "Prompt field must be an alphanumeric identifier")
    .optional()
    .default("prompt"),
  responseTextField: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_.]+$/, "Response field must be a valid field key")
    .optional(),
  label: z.string().trim().min(1).max(80).optional(),
});

export const ModelAgentConfigSchema = z.object({
  kind: z.literal("model"),
  baseUrl: z
    .string()
    .trim()
    .max(1024)
    .url("Base URL must be a valid HTTP or HTTPS URL")
    .optional()
    .default("https://api.openai.com/v1"),
  apiKey: z
    .string()
    .trim()
    .min(1, "API key is required for configured model execution")
    .max(2048, "API key is too long"),
  model: z
    .string()
    .trim()
    .min(1, "Model identifier is required")
    .max(120, "Model identifier is too long"),
  systemPrompt: z
    .string()
    .trim()
    .max(
      EXECUTION_LIMITS.MAX_SYSTEM_PROMPT_LENGTH,
      `System prompt cannot exceed ${EXECUTION_LIMITS.MAX_SYSTEM_PROMPT_LENGTH} characters`
    )
    .optional()
    .default("You are a helpful, accurate AI assistant."),
  temperature: z.number().min(0).max(2).optional().default(0),
  maxTokens: z.number().int().min(32).max(2048).optional().default(512),
  label: z.string().trim().min(1).max(80).optional(),
});

export const AgentConfigSchema = z.discriminatedUnion("kind", [
  DemoAgentConfigSchema,
  HttpAgentConfigSchema,
  ModelAgentConfigSchema,
]);

export const RunConfigInputSchema = z
  .object({
    concurrency: z
      .number()
      .int()
      .min(EXECUTION_LIMITS.MIN_CONCURRENCY)
      .max(EXECUTION_LIMITS.MAX_CONCURRENCY)
      .optional()
      .default(EXECUTION_LIMITS.DEFAULT_CONCURRENCY),
    timeoutMs: z
      .number()
      .int()
      .min(EXECUTION_LIMITS.MIN_TIMEOUT_MS)
      .max(EXECUTION_LIMITS.MAX_TIMEOUT_MS)
      .optional()
      .default(EXECUTION_LIMITS.DEFAULT_TIMEOUT_MS),
    maxTestsPerSuite: z.number().int().min(1).max(8).optional(),
  })
  .optional()
  .default({
    concurrency: EXECUTION_LIMITS.DEFAULT_CONCURRENCY,
    timeoutMs: EXECUTION_LIMITS.DEFAULT_TIMEOUT_MS,
  });

export const CreateRunRequestSchema = z.object({
  agent: AgentConfigSchema,
  suites: z
    .array(SuiteCategorySchema)
    .min(1, "Select at least one test suite to execute")
    .max(4)
    .transform((arr) => Array.from(new Set(arr)) as SuiteCategory[]),
  config: RunConfigInputSchema,
});

export const PublicIdParamSchema = z
  .string()
  .trim()
  .min(8, "Invalid report ID")
  .max(64, "Invalid report ID")
  .regex(/^[a-zA-Z0-9_-]+$/, "Report ID contains invalid characters");
=======
  tokenUsage: {
    inputTokens: number | null;
    outputTokens: number | null;
    totalTokens: number | null;
    source: 'provider' | 'estimated' | 'unavailable';
    note: string;
  };
  estimatedCostUsd: {
    amount: number | null;
    available: boolean;
    note: string;
  };
  methodology: string;
}

export interface EvaluationReport {
  id: string;
  createdAt: string;
  agentSummary: {
    kind: AgentKind;
    label: string;
    model?: string;
  };
  categoriesRun: EvaluationCategory[];
  overallScore: number;
  overallMethodology: string;
  reliability?: ReliabilityResult;
  robustness?: RobustnessResult;
  accuracy?: AccuracyResult;
  performance?: PerformanceResult;
}
>>>>>>> 63f658c (agents)
