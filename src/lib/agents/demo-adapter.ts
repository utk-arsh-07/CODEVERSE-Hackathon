import type {
  AgentExecutionRequest,
  AgentExecutionResponse,
  DemoAgentConfig,
} from '../contracts';
import { executeDemoTurn } from '../demo';
import type { AgentAdapter } from './types';

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('Execution aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error('Execution aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class DemoAgentAdapter implements AgentAdapter {
  readonly kind = 'demo' as const;
  readonly label: string;
  private readonly config: DemoAgentConfig;

  constructor(config: DemoAgentConfig) {
    this.config = config;
    this.label = config.label ?? config.demoAgentId;
  }

  async execute(request: AgentExecutionRequest): Promise<AgentExecutionResponse> {
    const startedAt = performance.now();

    if (request.signal?.aborted) {
      throw request.signal.reason ?? new Error('Execution aborted');
    }

    // Small bounded delay (5ms) so concurrency & cancellation are exercised cleanly
    await sleepWithAbort(5, request.signal);

    const turn = executeDemoTurn(this.config.demoAgentId, request.testCase);
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

    return {
      outputText: turn.outputText,
      latencyMs,
      tokenUsage: {
        promptTokens: turn.promptTokens,
        completionTokens: turn.completionTokens,
        totalTokens: turn.promptTokens + turn.completionTokens,
        isEstimated: false,
      },
      statusCode: 200,
    };
  }
}
