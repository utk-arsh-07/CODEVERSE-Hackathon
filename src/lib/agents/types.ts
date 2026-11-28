import type {
  AgentExecutionRequest,
  AgentExecutionResponse,
  AgentKind,
  TokenUsage,
} from '../contracts';

export interface AgentAdapter {
  readonly kind: AgentKind;
  readonly label: string;
  execute(request: AgentExecutionRequest): Promise<AgentExecutionResponse>;
}

export function unavailableTokenUsage(): TokenUsage {
  return {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    isEstimated: true,
  };
}
