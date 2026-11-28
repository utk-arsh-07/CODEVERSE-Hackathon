import type {
  AgentExecutionInput,
  AgentExecutionResult,
  DemoAgentId,
} from '../contracts';
import { DEMO_AGENTS, executeDemoAgent } from '../demo';
import {
  type AgentAdapter,
  buildErrorResult,
  unavailableUsage,
} from './types';

export class DemoAgentAdapter implements AgentAdapter {
  readonly kind = 'demo' as const;
  readonly label: string;
  private readonly demoId: DemoAgentId;

  constructor(demoId: DemoAgentId) {
    this.demoId = demoId;
    this.label = DEMO_AGENTS[demoId]?.name ?? demoId;
  }

  async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
    const start = performance.now();

    if (input.signal?.aborted) {
      return buildErrorResult(
        Math.max(0, performance.now() - start),
        'ABORTED',
        'Execution aborted before start.',
        { retryable: false }
      );
    }

    try {
      const response = executeDemoAgent(this.demoId, input.input);
      const latencyMs = Math.max(0, performance.now() - start);
      return {
        ok: true,
        output: response.output,
        latencyMs,
        usage: unavailableUsage(),
        toolCalls: response.toolCalls,
      };
    } catch (err) {
      const latencyMs = Math.max(0, performance.now() - start);
      const message =
        err instanceof Error ? err.message : 'Demo agent execution failed.';
      return buildErrorResult(latencyMs, 'UNKNOWN', message, {
        retryable: false,
      });
    }
  }
}
