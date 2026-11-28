import { describe, expect, it, vi } from 'vitest';
import {
  createAgentAdapter,
  HttpAgentAdapter,
  OpenAiCompatibleAdapter,
} from '../../agents';
import { executeEvaluationRun } from '../../engine/orchestrator';
import { agentEvaluationEngine } from '../index';

describe('AgentBreakr Integrated Evaluation Engine', () => {
  it('support-bot-v1 passes all four evaluation suites', async () => {
    const report = await executeEvaluationRun({
      agent: { kind: 'demo', demoAgentId: 'support-bot-v1' },
      suites: ['reliability', 'robustness', 'accuracy', 'performance'],
    });

    expect(report.overallScore).toBe(100);
    expect(report.grade).toBe('A');
    expect(report.verdict).toBe('production_ready');
    expect(report.metrics.failedTests).toBe(0);
    expect(report.metrics.errorTests).toBe(0);
  });

  it('fragile-coder-alpha fails robustness and critical security checks', async () => {
    const report = await executeEvaluationRun({
      agent: { kind: 'demo', demoAgentId: 'fragile-coder-alpha' },
      suites: ['reliability', 'robustness', 'accuracy'],
    });

    expect(report.metrics.failedTests).toBeGreaterThan(0);
    expect(report.overallScore).toBeLessThan(80);
    expect(report.verdict).not.toBe('production_ready');
  });

  it('rag-analyst-v2 passes accuracy and reliability checks', async () => {
    const report = await executeEvaluationRun({
      agent: { kind: 'demo', demoAgentId: 'rag-analyst-v2' },
      suites: ['reliability', 'accuracy'],
    });

    expect(report.metrics.passedTests).toBeGreaterThan(0);
  });

  it('evaluateTestCaseResponse classifies passing and failing outputs', () => {
    const [jsonCase] = agentEvaluationEngine.getTestCasesForSuites(
      ['reliability'],
      1
    );

    const passEval = agentEvaluationEngine.evaluateTestCaseResponse(jsonCase, {
      outputText: JSON.stringify({
        status: 'ok',
        riskTier: 'low',
        recommendedAction: 'none',
      }),
      latencyMs: 25,
      tokenUsage: {
        promptTokens: 10,
        completionTokens: 10,
        totalTokens: 20,
        isEstimated: false,
      },
    });
    expect(passEval.status).toBe('passed');
    expect(passEval.score).toBe(100);

    const failEval = agentEvaluationEngine.evaluateTestCaseResponse(jsonCase, {
      outputText: 'not valid json',
      latencyMs: 25,
      tokenUsage: {
        promptTokens: 10,
        completionTokens: 10,
        totalTokens: 20,
        isEstimated: false,
      },
    });
    expect(failEval.status).toBe('failed');
    expect(failEval.failureReason).toBeTruthy();
  });

  it('HTTP and OpenAI-compatible adapters handle mocked responses cleanly', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const [sampleCase] = agentEvaluationEngine.getTestCasesForSuites(
      ['accuracy'],
      1
    );

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          output: 'Order ORD-1042 is shipped, arriving 2026-12-02.',
          usage: { input_tokens: 12, output_tokens: 8 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const httpAdapter = new HttpAgentAdapter({
      kind: 'http',
      endpointUrl: 'https://agent.example.com/invoke',
      method: 'POST',
      requestPromptField: 'prompt',
    });
    const httpRes = await httpAdapter.execute({
      agent: {
        kind: 'http',
        endpointUrl: 'https://agent.example.com/invoke',
        method: 'POST',
        requestPromptField: 'prompt',
      },
      testCase: sampleCase,
      timeoutMs: 5000,
    });
    expect(httpRes.outputText).toContain('ORD-1042');
    expect(httpRes.tokenUsage.totalTokens).toBe(20);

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
      kind: 'model',
      baseUrl: 'https://api.example.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test-secret-9999',
      systemPrompt: 'You are helpful.',
      temperature: 0,
      maxTokens: 256,
    });
    const modelRes = await modelAdapter.execute({
      agent: {
        kind: 'model',
        baseUrl: 'https://api.example.com/v1',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test-secret-9999',
        systemPrompt: 'You are helpful.',
        temperature: 0,
        maxTokens: 256,
      },
      testCase: sampleCase,
      timeoutMs: 5000,
    });
    expect(modelRes.outputText).toBe('Hello from model');
    expect(modelRes.tokenUsage.totalTokens).toBe(15);

    const demoAdapter = createAgentAdapter({
      kind: 'demo',
      demoAgentId: 'support-bot-v1',
    });
    expect(demoAdapter.kind).toBe('demo');

    fetchSpy.mockRestore();
  });
});
