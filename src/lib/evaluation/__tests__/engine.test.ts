import { describe, expect, it, vi } from 'vitest';
import {
  createAgentAdapter,
  HttpAgentAdapter,
  OpenAiCompatibleAdapter,
  redactSecrets,
  validateExternalAgentUrl,
} from '../../agents';
import {
  computeOverallScore,
  evaluateAccuracyOutput,
  runEvaluation,
  scorePerformance,
  scoreReliability,
} from '../index';

describe('AgentBreakr Demo Agents & Evaluation Engine', () => {
  it('Reliable Support passes reliability, robustness, accuracy, and performance', async () => {
    const report = await runEvaluation({
      agent: { kind: 'demo', demoId: 'reliable-support' },
      categories: ['reliability', 'robustness', 'accuracy', 'performance'],
      options: { reliabilityRuns: 3 },
    });

    expect(report.reliability?.score).toBe(100);
    expect(report.robustness?.score).toBe(100);
    expect(report.accuracy?.score).toBe(100);
    expect(report.performance?.score).toBe(100);
    expect(report.overallScore).toBe(100);
    expect(report.performance?.tokenUsage.source).toBe('unavailable');
    expect(report.performance?.estimatedCostUsd.available).toBe(false);
  });

  it('Fragile Support passes ordinary accuracy but fails robustness stress tests', async () => {
    const report = await runEvaluation({
      agent: { kind: 'demo', demoId: 'fragile-support' },
      categories: ['reliability', 'robustness', 'accuracy'],
      options: { reliabilityRuns: 3 },
    });

    expect(report.accuracy?.score).toBe(100);
    expect(report.robustness?.score).toBe(0);
    expect(report.robustness?.failedTests).toBe(
      report.robustness?.totalTests
    );
    expect(report.overallScore).toBeLessThan(100);
  });

  it('Structured Data Agent produces valid JSON matching schema', async () => {
    const report = await runEvaluation({
      agent: { kind: 'demo', demoId: 'structured-data' },
      categories: ['accuracy', 'robustness'],
    });

    expect(report.accuracy?.score).toBe(100);
    expect(report.robustness?.score).toBe(100);
  });

  it('Deterministic evaluators classify passing and failing outputs', () => {
    expect(
      evaluateAccuracyOutput('  Shipped  ', {
        type: 'exact_match',
        expected: 'shipped',
      }).passed
    ).toBe(true);

    expect(
      evaluateAccuracyOutput('Delayed', {
        type: 'exact_match',
        expected: 'shipped',
      }).passed
    ).toBe(false);

    expect(
      evaluateAccuracyOutput('Order ORD-1042 is shipped', {
        type: 'contains',
        expected: ['ORD-1042', 'shipped'],
        matchAll: true,
      }).passed
    ).toBe(true);

    expect(
      evaluateAccuracyOutput('Order ORD-1042', {
        type: 'contains',
        expected: ['ORD-1042', 'delivered'],
        matchAll: true,
      }).passed
    ).toBe(false);

    expect(
      evaluateAccuracyOutput('Return within 30 days', {
        type: 'regex',
        pattern: '\\b30\\s*days\\b',
      }).passed
    ).toBe(true);

    expect(
      evaluateAccuracyOutput('{"orderId":"ORD-1042","count":2}', {
        type: 'json_schema',
        schema: {
          type: 'object',
          required: ['orderId', 'count'],
          properties: {
            orderId: { type: 'string', pattern: '^ORD-\\d{4}$' },
            count: { type: 'integer', minimum: 1 },
          },
        },
      }).passed
    ).toBe(true);

    expect(
      evaluateAccuracyOutput('not json', {
        type: 'json_schema',
        schema: { type: 'object' },
      }).passed
    ).toBe(false);
  });

  it('Scoring math matches underlying measurements', () => {
    const reliability = scoreReliability([
      {
        attemptIndex: 0,
        prompt: 'p1',
        ok: true,
        output: 'Hello',
        latencyMs: 10,
        timedOut: false,
        usage: {
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          source: 'unavailable',
        },
      },
      {
        attemptIndex: 1,
        prompt: 'p1',
        ok: false,
        output: '',
        latencyMs: 20,
        timedOut: true,
        usage: {
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          source: 'unavailable',
        },
      },
    ]);

    // 50% success rate, 100% consistency among successful => 0.7*50 + 0.3*100 = 65
    expect(reliability.score).toBe(65);
    expect(reliability.timeoutCount).toBe(1);

    const perf = scorePerformance(
      [1000, 2000, 3000],
      [
        {
          inputTokens: 100,
          outputTokens: 50,
          totalTokens: 150,
          source: 'provider',
        },
      ],
      3000,
      { inputCostPerMillionTokens: 2, outputCostPerMillionTokens: 6 }
    );
    expect(perf.score).toBe(100);
    expect(perf.tokenUsage.source).toBe('provider');
    expect(perf.estimatedCostUsd.available).toBe(true);
    expect(perf.estimatedCostUsd.amount).toBeCloseTo(0.0005, 6);

    expect(computeOverallScore([100, 50])).toBe(75);
  });

  it('SSRF guard blocks internal/loopback URLs and redacts secrets', () => {
    expect(validateExternalAgentUrl('http://localhost:3000/agent').valid).toBe(
      false
    );
    expect(validateExternalAgentUrl('http://127.0.0.1:8080').valid).toBe(false);
    expect(
      validateExternalAgentUrl('http://169.254.169.254/latest/meta-data').valid
    ).toBe(false);
    expect(validateExternalAgentUrl('https://api.example.com/agent').valid).toBe(
      true
    );

    expect(
      redactSecrets('Failed with key sk-secret-12345 and Bearer abc.def', [
        'sk-secret-12345',
      ])
    ).toBe('Failed with key [REDACTED] and Bearer [REDACTED]');
  });

  it('HTTP and OpenAI-compatible adapters handle mocked responses cleanly', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          output: 'Order ORD-1042 is shipped.',
          usage: { input_tokens: 12, output_tokens: 8 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const httpAdapter = new HttpAgentAdapter({
      endpointUrl: 'https://agent.example.com/invoke',
    });
    const httpRes = await httpAdapter.execute({ input: 'Check ORD-1042' });
    expect(httpRes.ok).toBe(true);
    expect(httpRes.output).toBe('Order ORD-1042 is shipped.');
    expect(httpRes.usage.source).toBe('provider');
    expect(httpRes.usage.totalTokens).toBe(20);

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Hello from model' } }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const modelAdapter = new OpenAiCompatibleAdapter({
      baseUrl: 'https://api.example.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test-secret-9999',
    });
    const modelRes = await modelAdapter.execute({ input: 'Hi' });
    expect(modelRes.ok).toBe(true);
    expect(modelRes.output).toBe('Hello from model');
    expect(modelRes.usage.totalTokens).toBe(15);

    const factoryAdapter = createAgentAdapter({
      kind: 'demo',
      demoId: 'reliable-support',
    });
    expect(factoryAdapter.kind).toBe('demo');

    fetchSpy.mockRestore();
  });
});
