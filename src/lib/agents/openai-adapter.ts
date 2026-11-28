import type {
  AgentExecutionRequest,
  AgentExecutionResponse,
  ModelAgentConfig,
  TokenUsage,
} from '../contracts';
import {
  redactSecretsFromText,
  safeExternalFetch,
} from '../security';
import { type AgentAdapter, unavailableTokenUsage } from './types';

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
  };
}

function buildCompletionsEndpoint(baseUrl?: string): string {
  const normalized = (baseUrl || 'https://api.openai.com/v1')
    .trim()
    .replace(/\/+$/, '');
  return normalized.endsWith('/chat/completions')
    ? normalized
    : `${normalized}/chat/completions`;
}

function parseUsage(usage: OpenAiChatResponse['usage']): TokenUsage {
  if (!usage || typeof usage !== 'object') {
    return unavailableTokenUsage();
  }
  const promptTokens =
    typeof usage.prompt_tokens === 'number' ? usage.prompt_tokens : 0;
  const completionTokens =
    typeof usage.completion_tokens === 'number' ? usage.completion_tokens : 0;
  const totalTokens =
    typeof usage.total_tokens === 'number'
      ? usage.total_tokens
      : promptTokens + completionTokens;

  if (promptTokens === 0 && completionTokens === 0 && totalTokens === 0) {
    return unavailableTokenUsage();
  }

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    isEstimated: false,
  };
}

export class OpenAiCompatibleAdapter implements AgentAdapter {
  readonly kind = 'model' as const;
  readonly label: string;
  private readonly config: ModelAgentConfig;

  constructor(config: ModelAgentConfig) {
    this.config = config;
    this.label = config.label ?? config.model;
  }

  async execute(request: AgentExecutionRequest): Promise<AgentExecutionResponse> {
    const startedAt = performance.now();
    const endpoint = buildCompletionsEndpoint(this.config.baseUrl);

    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    const systemPrompt =
      request.testCase.systemContext ?? this.config.systemPrompt;
    if (systemPrompt && systemPrompt.trim()) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: request.testCase.prompt });

    const res = await safeExternalFetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages,
        temperature: this.config.temperature ?? 0,
        max_tokens: this.config.maxTokens ?? 512,
      }),
      timeoutMs: request.timeoutMs,
      signal: request.signal,
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const rawText = res.text;

    if (!res.ok) {
      throw new Error(
        redactSecretsFromText(
          `Model API returned status ${res.status}: ${rawText.slice(0, 200)}`,
          [this.config.apiKey]
        )
      );
    }

    let parsed: OpenAiChatResponse;
    try {
      parsed = JSON.parse(rawText) as OpenAiChatResponse;
    } catch {
      throw new Error('Model API returned invalid JSON.');
    }

    const content = parsed.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      throw new Error('Model API response missing choices[0].message.content.');
    }

    return {
      outputText: redactSecretsFromText(content, [this.config.apiKey]),
      latencyMs,
      tokenUsage: parseUsage(parsed.usage),
      statusCode: res.status,
    };
  }
}
