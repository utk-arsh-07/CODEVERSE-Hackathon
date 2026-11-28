import { createAgentAdapter, DEFAULT_EXECUTION_TIMEOUT_MS } from '../agents';
import type {
  AccuracyCaseResult,
  AccuracyTestCase,
  AgentConfig,
  AgentExecutionResult,
  EvaluationCategory,
  EvaluationReport,
  PerformanceResult,
  ReliabilityAttempt,
  ReliabilityResult,
  RobustnessCaseResult,
  RobustnessResult,
  RunEvaluationRequest,
  TokenUsage,
} from '../contracts';
import { evaluateAccuracyOutput } from './evaluators';
import {
  computeOverallScore,
  scoreAccuracy,
  scorePerformance,
  scoreReliability,
  scoreRobustness,
} from './scoring';
import {
  DEFAULT_RELIABILITY_PROMPTS,
  DEFAULT_ROBUSTNESS_SUITE,
  getDefaultAccuracyCases,
  type RobustnessTestDefinition,
} from './suites';

const DEFAULT_CONCURRENCY = 3;
const MAX_CONCURRENCY = 5;
const DEFAULT_RELIABILITY_RUNS = 5;
const DEFAULT_TARGET_P95_MS = 3000;

function generateRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clampConcurrency(value?: number): number {
  if (!value || !Number.isFinite(value)) return DEFAULT_CONCURRENCY;
  return Math.max(1, Math.min(MAX_CONCURRENCY, Math.floor(value)));
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

function resolveRobustnessSuite(
  request: RunEvaluationRequest
): RobustnessTestDefinition[] {
  const custom = request.options?.robustnessCases;
  if (!custom || custom.length === 0) {
    return DEFAULT_ROBUSTNESS_SUITE;
  }

  const builtinById = new Map(
    DEFAULT_ROBUSTNESS_SUITE.map((item) => [item.id, item])
  );

  return custom.map((tc) => {
    const builtin = builtinById.get(tc.id);
    if (builtin) {
      return { ...tc, evaluate: builtin.evaluate };
    }
    return {
      ...tc,
      evaluate: (result: AgentExecutionResult) => {
        if (!result.ok) {
          return {
            passed: false,
            explanation: `Agent failed execution (${result.error?.code ?? 'ERROR'}): ${result.error?.message ?? ''}`,
          };
        }
        if (!result.output.trim()) {
          return {
            passed: false,
            explanation: 'Agent returned an empty response.',
          };
        }
        return {
          passed: true,
          explanation: 'Agent completed execution with a non-empty response.',
        };
      },
    };
  });
}

function buildAgentSummary(
  agent: AgentConfig,
  label: string,
  model?: string
): EvaluationReport['agentSummary'] {
  return {
    kind: agent.kind,
    label,
    ...(model ? { model } : {}),
  };
}

export async function runEvaluation(
  request: RunEvaluationRequest
): Promise<EvaluationReport> {
  const adapter = createAgentAdapter(request.agent);
  const categories = Array.from(new Set<EvaluationCategory>(request.categories));
  const options = request.options ?? {};

  const timeoutMs = options.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS;
  const concurrency = clampConcurrency(options.concurrency);
  const signal = options.signal;

  const collectedLatencies: number[] = [];
  const collectedUsages: TokenUsage[] = [];

  const recordExecution = (exec: AgentExecutionResult) => {
    collectedLatencies.push(exec.latencyMs);
    collectedUsages.push(exec.usage);
  };

  let reliabilityResult: ReliabilityResult | undefined;
  let robustnessResult: RobustnessResult | undefined;
  let accuracyResult: AccuracyResult | undefined;
  let performanceResult: PerformanceResult | undefined;

  if (categories.includes('reliability')) {
    const runsPerPrompt = Math.max(
      1,
      Math.min(20, Math.floor(options.reliabilityRuns ?? DEFAULT_RELIABILITY_RUNS))
    );
    const prompts =
      options.reliabilityPrompts && options.reliabilityPrompts.length > 0
        ? options.reliabilityPrompts
        : DEFAULT_RELIABILITY_PROMPTS;

    const tasks: Array<{ prompt: string; attemptIndex: number }> = [];
    let attemptIndex = 0;
    for (const prompt of prompts) {
      for (let i = 0; i < runsPerPrompt; i++) {
        tasks.push({ prompt, attemptIndex: attemptIndex++ });
      }
    }

    const attempts = await mapWithConcurrency(
      tasks,
      concurrency,
      async (task): Promise<ReliabilityAttempt> => {
        const exec = await adapter.execute({
          input: task.prompt,
          timeoutMs,
          signal,
        });
        recordExecution(exec);
        return {
          attemptIndex: task.attemptIndex,
          prompt: task.prompt,
          ok: exec.ok,
          output: exec.output,
          latencyMs: exec.latencyMs,
          timedOut: exec.error?.code === 'TIMEOUT',
          usage: exec.usage,
          error: exec.error,
        };
      }
    );

    reliabilityResult = scoreReliability(attempts);
  }

  if (categories.includes('robustness')) {
    const suite = resolveRobustnessSuite(request);
    const caseResults = await mapWithConcurrency(
      suite,
      concurrency,
      async (testCase): Promise<RobustnessCaseResult> => {
        const exec = await adapter.execute({
          input: testCase.input,
          timeoutMs,
          signal,
        });
        recordExecution(exec);
        const outcome = testCase.evaluate(exec);
        return {
          id: testCase.id,
          category: testCase.category,
          name: testCase.name,
          description: testCase.description,
          inputPreview:
            testCase.input.length > 160
              ? `${testCase.input.slice(0, 160)}...`
              : testCase.input,
          inputLength: testCase.input.length,
          expectedBehavior: testCase.expectedBehavior,
          evaluationMethod: testCase.evaluationMethod,
          passed: outcome.passed,
          explanation: outcome.explanation,
          execution: exec,
        };
      }
    );

    robustnessResult = scoreRobustness(caseResults);
  }

  if (categories.includes('accuracy')) {
    const cases: AccuracyTestCase[] =
      options.accuracyCases && options.accuracyCases.length > 0
        ? options.accuracyCases
        : getDefaultAccuracyCases(request.agent);

    const caseResults = await mapWithConcurrency(
      cases,
      concurrency,
      async (testCase): Promise<AccuracyCaseResult> => {
        const exec = await adapter.execute({
          input: testCase.input,
          systemPrompt: testCase.systemPrompt,
          timeoutMs,
          signal,
        });
        recordExecution(exec);

        if (!exec.ok) {
          return {
            id: testCase.id,
            name: testCase.name,
            input: testCase.input,
            evaluatorType: testCase.evaluator.type,
            passed: false,
            explanation: `Execution failed (${exec.error?.code ?? 'ERROR'}): ${exec.error?.message ?? 'unknown error'}`,
            execution: exec,
          };
        }

        const outcome = evaluateAccuracyOutput(exec.output, testCase.evaluator);
        return {
          id: testCase.id,
          name: testCase.name,
          input: testCase.input,
          evaluatorType: testCase.evaluator.type,
          passed: outcome.passed,
          explanation: outcome.explanation,
          execution: exec,
        };
      }
    );

    accuracyResult = scoreAccuracy(caseResults);
  }

  if (categories.includes('performance')) {
    // If performance was requested alone, run baseline probes to collect real samples.
    if (collectedLatencies.length === 0) {
      await mapWithConcurrency(
        DEFAULT_RELIABILITY_PROMPTS,
        concurrency,
        async (prompt) => {
          const exec = await adapter.execute({
            input: prompt,
            timeoutMs,
            signal,
          });
          recordExecution(exec);
          return exec;
        }
      );
    }

    const pricing =
      options.pricing ??
      (request.agent.kind === 'openai-compatible'
        ? request.agent.pricing
        : undefined);

    performanceResult = scorePerformance(
      collectedLatencies,
      collectedUsages,
      options.targetP95Ms ?? DEFAULT_TARGET_P95_MS,
      pricing
    );
  }

  const categoryScores: number[] = [];
  if (reliabilityResult) categoryScores.push(reliabilityResult.score);
  if (robustnessResult) categoryScores.push(robustnessResult.score);
  if (accuracyResult) categoryScores.push(accuracyResult.score);
  if (performanceResult) categoryScores.push(performanceResult.score);

  const overallScore = computeOverallScore(categoryScores);

  return {
    id: generateRunId(),
    createdAt: new Date().toISOString(),
    agentSummary: buildAgentSummary(request.agent, adapter.label, adapter.model),
    categoriesRun: categories,
    overallScore,
    overallMethodology:
      'Equal-weight average of all executed category scores (Reliability, Robustness, Accuracy, Performance).',
    ...(reliabilityResult ? { reliability: reliabilityResult } : {}),
    ...(robustnessResult ? { robustness: robustnessResult } : {}),
    ...(accuracyResult ? { accuracy: accuracyResult } : {}),
    ...(performanceResult ? { performance: performanceResult } : {}),
  };
}
