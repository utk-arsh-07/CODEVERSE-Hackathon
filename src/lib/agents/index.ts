import type {
  AgentConfig,
  AgentExecutionInput,
  AgentExecutionResult,
} from '../contracts';
import { DemoAgentAdapter } from './demo-adapter';
import { HttpAgentAdapter } from './http-adapter';
import { OpenAiCompatibleAdapter } from './openai-adapter';
import type { AgentAdapter } from './types';

export function createAgentAdapter(config: AgentConfig): AgentAdapter {
  switch (config.kind) {
    case 'demo':
      return new DemoAgentAdapter(config.demoId);
    case 'http':
      return new HttpAgentAdapter({
        endpointUrl: config.endpointUrl,
        systemPrompt: config.systemPrompt,
        headers: config.headers,
        metadata: config.metadata,
      });
    case 'openai-compatible':
      return new OpenAiCompatibleAdapter({
        baseUrl: config.baseUrl,
        model: config.model,
        apiKey: config.apiKey,
        systemPrompt: config.systemPrompt,
        temperature: config.temperature,
        maxTokens: config.maxTokens,
      });
    default: {
      const exhaustiveCheck: never = config;
      throw new Error(`Unsupported agent kind: ${String(exhaustiveCheck)}`);
    }
  }
}

export async function executeAgent(
  config: AgentConfig,
  input: AgentExecutionInput
): Promise<AgentExecutionResult> {
  const adapter = createAgentAdapter(config);
  return adapter.execute(input);
}

export {
  DemoAgentAdapter,
  HttpAgentAdapter,
  OpenAiCompatibleAdapter,
};
export { redactSecrets, validateExternalAgentUrl } from './url-guard';
export {
  DEFAULT_EXECUTION_TIMEOUT_MS,
  MAX_RESPONSE_BYTES,
  unavailableUsage,
  type AgentAdapter,
} from './types';
