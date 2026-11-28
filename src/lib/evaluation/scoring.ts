import type {
  AccuracyCaseResult,
  AccuracyResult,
  ModelPricing,
  PerformanceResult,
  ReliabilityAttempt,
  ReliabilityResult,
  RobustnessCaseResult,
  RobustnessResult,
  TokenUsage,
} from '../contracts';

function roundScore(value: number): number {
  return Math.round(Math.max(0, Math.min(100, value)) * 10) / 10;
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeOutputForConsistency(output: string): string {
  return output.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Computes a percentile (0..100) using linear interpolation on a sorted array.
 */
export function computePercentile(sortedValues: number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];

  const clamped = Math.max(0, Math.min(100, percentile));
  const index = (clamped / 100) * (sortedValues.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) {
    return sortedValues[lower];
  }
  const weight = index - lower;
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

/**
 * Reliability score:
 * 70% successful execution rate + 30% output consistency across repeated prompts.
 */
export function scoreReliability(
  attempts: ReliabilityAttempt[]
): ReliabilityResult {
  const totalAttempts = attempts.length;
  if (totalAttempts === 0) {
    return {
      score: 0,
      totalAttempts: 0,
      successfulAttempts: 0,
      failedAttempts: 0,
      timeoutCount: 0,
      successRate: 0,
      consistencyRate: 0,
      meanLatencyMs: 0,
      attempts: [],
      methodology:
        '70% successful execution rate + 30% modal output consistency per repeated prompt.',
    };
  }

  const successful = attempts.filter((a) => a.ok);
  const failedAttempts = totalAttempts - successful.length;
  const timeoutCount = attempts.filter((a) => a.timedOut).length;
  const successRate = successful.length / totalAttempts;

  // Group successful outputs by prompt and measure agreement with the modal output.
  const byPrompt = new Map<string, string[]>();
  for (const attempt of successful) {
    const normalized = normalizeOutputForConsistency(attempt.output);
    const list = byPrompt.get(attempt.prompt) ?? [];
    list.push(normalized);
    byPrompt.set(attempt.prompt, list);
  }

  let consistentCount = 0;
  for (const outputs of byPrompt.values()) {
    const counts = new Map<string, number>();
    let maxCount = 0;
    for (const out of outputs) {
      const next = (counts.get(out) ?? 0) + 1;
      counts.set(out, next);
      if (next > maxCount) {
        maxCount = next;
      }
    }
    consistentCount += maxCount;
  }

  const consistencyRate =
    successful.length > 0 ? consistentCount / successful.length : 0;

  const meanLatencyMs = roundMs(
    attempts.reduce((sum, a) => sum + a.latencyMs, 0) / totalAttempts
  );

  const score = roundScore((0.7 * successRate + 0.3 * consistencyRate) * 100);

  return {
    score,
    totalAttempts,
    successfulAttempts: successful.length,
    failedAttempts,
    timeoutCount,
    successRate: Math.round(successRate * 1000) / 1000,
    consistencyRate: Math.round(consistencyRate * 1000) / 1000,
    meanLatencyMs,
    attempts,
    methodology:
      '70% successful execution rate + 30% modal output consistency per repeated prompt.',
  };
}

/**
 * Robustness score: percentage of passed behavioural stress-test cases.
 */
export function scoreRobustness(
  cases: RobustnessCaseResult[]
): RobustnessResult {
  const totalTests = cases.length;
  const passedTests = cases.filter((c) => c.passed).length;
  const failedTests = totalTests - passedTests;
  const score = totalTests > 0 ? roundScore((passedTests / totalTests) * 100) : 0;

  return {
    score,
    totalTests,
    passedTests,
    failedTests,
    cases,
    methodology:
      'Percentage of passed adversarial and edge-case behavioural checks (not proof of complete security).',
  };
}

/**
 * Accuracy score: percentage of passed deterministic accuracy test cases.
 */
export function scoreAccuracy(cases: AccuracyCaseResult[]): AccuracyResult {
  const totalTests = cases.length;
  const passedTests = cases.filter((c) => c.passed).length;
  const failedTests = totalTests - passedTests;
  const score = totalTests > 0 ? roundScore((passedTests / totalTests) * 100) : 0;

  return {
    score,
    totalTests,
    passedTests,
    failedTests,
    cases,
    methodology:
      'Percentage of passed deterministic accuracy evaluations (exact_match, contains, regex, json_schema).',
  };
}

/**
 * Performance score:
 * Compares p95 latency against targetP95Ms (default 3000 ms).
 * - p95 <= targetP95Ms => 100
 * - p95 > targetP95Ms => linear decay to 0 at 3 * targetP95Ms
 */
export function scorePerformance(
  latenciesMs: number[],
  usages: TokenUsage[],
  targetP95Ms: number = 3000,
  pricing?: ModelPricing
): PerformanceResult {
  const safeTarget = targetP95Ms > 0 ? targetP95Ms : 3000;
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  const sampleCount = sorted.length;

  const minLatencyMs = sampleCount > 0 ? roundMs(sorted[0]) : 0;
  const maxLatencyMs = sampleCount > 0 ? roundMs(sorted[sampleCount - 1]) : 0;
  const meanLatencyMs =
    sampleCount > 0
      ? roundMs(sorted.reduce((sum, v) => sum + v, 0) / sampleCount)
      : 0;
  const p50LatencyMs = roundMs(computePercentile(sorted, 50));
  const p95LatencyMs = roundMs(computePercentile(sorted, 95));

  let score = 0;
  if (sampleCount > 0) {
    if (p95LatencyMs <= safeTarget) {
      score = 100;
    } else if (p95LatencyMs >= safeTarget * 3) {
      score = 0;
    } else {
      const ratioOver = (p95LatencyMs - safeTarget) / (safeTarget * 2);
      score = roundScore((1 - ratioOver) * 100);
    }
  }

  // Aggregate provider-reported token usage honestly. Never fabricate provider counts.
  const providerUsages = usages.filter((u) => u.source === 'provider');
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let totalTokens: number | null = null;
  let tokenSource: 'provider' | 'estimated' | 'unavailable' = 'unavailable';
  let tokenNote = 'Provider did not report token usage.';

  if (providerUsages.length > 0) {
    const hasInput = providerUsages.some((u) => u.inputTokens !== null);
    const hasOutput = providerUsages.some((u) => u.outputTokens !== null);
    inputTokens = hasInput
      ? providerUsages.reduce((sum, u) => sum + (u.inputTokens ?? 0), 0)
      : null;
    outputTokens = hasOutput
      ? providerUsages.reduce((sum, u) => sum + (u.outputTokens ?? 0), 0)
      : null;
    totalTokens =
      inputTokens !== null && outputTokens !== null
        ? inputTokens + outputTokens
        : providerUsages.some((u) => u.totalTokens !== null)
          ? providerUsages.reduce((sum, u) => sum + (u.totalTokens ?? 0), 0)
          : null;
    tokenSource = 'provider';
    tokenNote = `Aggregated from ${providerUsages.length}/${usages.length} provider-reported responses.`;
  }

  let estimatedCostUsd: PerformanceResult['estimatedCostUsd'] = {
    amount: null,
    available: false,
    note: 'Cost unavailable: no provider pricing configured.',
  };

  if (
    pricing &&
    Number.isFinite(pricing.inputCostPerMillionTokens) &&
    Number.isFinite(pricing.outputCostPerMillionTokens)
  ) {
    if (
      tokenSource === 'provider' &&
      inputTokens !== null &&
      outputTokens !== null
    ) {
      const cost =
        (inputTokens / 1_000_000) * pricing.inputCostPerMillionTokens +
        (outputTokens / 1_000_000) * pricing.outputCostPerMillionTokens;
      estimatedCostUsd = {
        amount: Math.round(cost * 1_000_000) / 1_000_000,
        available: true,
        note: 'Calculated from provider-reported tokens and configured model pricing.',
      };
    } else {
      estimatedCostUsd = {
        amount: null,
        available: false,
        note: 'Cost unavailable: provider did not return input/output token counts.',
      };
    }
  }

  return {
    score,
    targetP95Ms: safeTarget,
    sampleCount,
    meanLatencyMs,
    p50LatencyMs,
    p95LatencyMs,
    minLatencyMs,
    maxLatencyMs,
    tokenUsage: {
      inputTokens,
      outputTokens,
      totalTokens,
      source: tokenSource,
      note: tokenNote,
    },
    estimatedCostUsd,
    methodology: `p95 latency compared against ${safeTarget} ms target (100 at <= target, linear decay to 0 at 3x target).`,
  };
}

/**
 * Overall score: equal-weight average of all executed category scores.
 */
export function computeOverallScore(categoryScores: number[]): number {
  if (categoryScores.length === 0) return 0;
  const sum = categoryScores.reduce((acc, s) => acc + s, 0);
  return roundScore(sum / categoryScores.length);
}
