import type {
  AgentConfig,
  AgentExecutionRequest,
  AgentExecutionResponse,
} from '../contracts';
import { DemoAgentAdapter } from './demo-adapter';
import { HttpAgentAdapter } from './http-adapter';
import { OpenAiCompatibleAdapter } from './openai-adapter';
import type { AgentAdapter } from './types';

export function createAgentAdapter(config: AgentConfig): AgentAdapter {
  switch (config.kind) {
    case 'demo':
      return new DemoAgentAdapter(config);
    case 'http':
      return new HttpAgentAdapter(config);
    case 'model':
      return new OpenAiCompatibleAdapter(config);
    default: {
      const exhaustiveCheck: never = config;
      throw new Error(`Unsupported agent kind: ${String(exhaustiveCheck)}`);
    }
  }
}

export async function executeAgent(
  request: AgentExecutionRequest
): Promise<AgentExecutionResponse> {
  const adapter = createAgentAdapter(request.agent);
  return adapter.execute(request);
}

export {
  DemoAgentAdapter,
  HttpAgentAdapter,
  OpenAiCompatibleAdapter,
};
export { unavailableTokenUsage, type AgentAdapter } from './types';
