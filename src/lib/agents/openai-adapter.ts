import type {
  AgentExecutionInput,
  AgentExecutionResult,
  TokenUsage,
  ToolCallRecord,
} from '../contracts';
import {
  type AgentAdapter,
  buildErrorResult,
  createAbortHandle,
  DEFAULT_EXECUTION_TIMEOUT_MS,
  readResponseTextBounded,
  unavailableUsage,
} from './types';
import { redactSecrets, validateExternalAgentUrl } from './url-guard';

export interface OpenAiCompatibleConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
  }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
  };
}

function buildCompletionsEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function parseOpenAiUsage(
  usage: OpenAiChatCompletionResponse['usage']
): TokenUsage {
  if (!usage || typeof usage !== 'object') {
    return unavailableUsage();
  }

  const inputTokens =
    typeof usage.prompt_tokens === 'number' &&
    Number.isFinite(usage.prompt_tokens)
      ? usage.prompt_tokens
      : null;

  const outputTokens =
    typeof usage.completion_tokens === 'number' &&
    Number.isFinite(usage.completion_tokens)
      ? usage.completion_tokens
      : null;

  const totalTokens =
    typeof usage.total_tokens === 'number' &&
    Number.isFinite(usage.total_tokens)
      ? usage.total_tokens
      : inputTokens !== null && outputTokens !== null
        ? inputTokens + outputTokens
        : null;

  if (inputTokens === null && outputTokens === null && totalTokens === null) {
    return unavailableUsage();
  }

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    source: 'provider',
  };
}

function parseToolCalls(
  rawToolCalls:
    | NonNullable<
        NonNullable<OpenAiChatCompletionResponse['choices']>[number]['message']
      >['tool_calls']
    | undefined
): ToolCallRecord[] | undefined {
  if (!Array.isArray(rawToolCalls) || rawToolCalls.length === 0) {
    return undefined;
  }

  return rawToolCalls.map((call) => {
    let parsedArgs: Record<string, unknown> = {};
    if (typeof call.function?.arguments === 'string') {
      try {
        const candidate = JSON.parse(call.function.arguments);
        if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
          parsedArgs = candidate as Record<string, unknown>;
        }
      } catch {
        parsedArgs = { raw: call.function.arguments };
      }
    }
    return {
      id: call.id,
      name: call.function?.name ?? 'unknown_tool',
      arguments: parsedArgs,
    };
  });
}

export class OpenAiCompatibleAdapter implements AgentAdapter {
  readonly kind = 'openai-compatible' as const;
  readonly label: string;
  readonly model: string;
  private readonly config: OpenAiCompatibleConfig;

  constructor(config: OpenAiCompatibleConfig) {
    this.config = config;
    this.model = config.model;
    this.label = `OpenAI-Compatible (${config.model})`;
  }

  async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
    const start = performance.now();

    if (!this.config.apiKey.trim()) {
      return buildErrorResult(
        0,
        'CONFIG_ERROR',
        'API key is required for OpenAI-compatible agents.',
        { retryable: false }
      );
    }

    if (!this.config.model.trim()) {
      return buildErrorResult(
        0,
        'CONFIG_ERROR',
        'Model name is required for OpenAI-compatible agents.',
        { retryable: false }
      );
    }

    const endpoint = buildCompletionsEndpoint(this.config.baseUrl);
    const validation = validateExternalAgentUrl(endpoint);
    if (!validation.valid || !validation.url) {
      return buildErrorResult(
        Math.max(0, performance.now() - start),
        'SSRF_BLOCKED',
        validation.reason ?? 'Blocked base URL.',
        { retryable: false }
      );
    }

    const abortHandle = createAbortHandle(
      input.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS,
      input.signal
    );

    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    const systemPrompt = input.systemPrompt ?? this.config.systemPrompt;
    if (systemPrompt && systemPrompt.trim()) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: input.input });

    try {
      const response = await fetch(validation.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages,
          temperature: this.config.temperature ?? 0,
          ...(this.config.maxTokens !== undefined
            ? { max_tokens: this.config.maxTokens }
            : {}),
        }),
        signal: abortHandle.signal,
      });

      const latencyMs = Math.max(0, performance.now() - start);

      if (!response.ok) {
        const bodyText = await readResponseTextBounded(response).catch(() => '');
        const code =
          response.status === 401 || response.status === 403
            ? 'AUTH_ERROR'
            : response.status === 429
              ? 'RATE_LIMIT'
              : 'HTTP_ERROR';

        return buildErrorResult(
          latencyMs,
          code,
          redactSecrets(
            `Model API returned HTTP ${response.status}${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`,
            [this.config.apiKey]
          ),
          {
            statusCode: response.status,
            retryable: response.status >= 500 || response.status === 429,
          }
        );
      }

      const rawText = await readResponseTextBounded(response);
      let parsed: OpenAiChatCompletionResponse;
      try {
        parsed = JSON.parse(rawText) as OpenAiChatCompletionResponse;
      } catch {
        return buildErrorResult(
          latencyMs,
          'INVALID_RESPONSE',
          'Model API returned invalid JSON.',
          { retryable: false }
        );
      }

      const message = parsed.choices?.[0]?.message;
      if (!message || (typeof message.content !== 'string' && !message.tool_calls)) {
        return buildErrorResult(
          latencyMs,
          'INVALID_RESPONSE',
          'Model API response did not contain choices[0].message.content.',
          { retryable: false }
        );
      }

      return {
        ok: true,
        output: message.content ?? '',
        latencyMs,
        usage: parseOpenAiUsage(parsed.usage),
        toolCalls: parseToolCalls(message.tool_calls),
      };
    } catch (err) {
      const latencyMs = Math.max(0, performance.now() - start);

      if (abortHandle.didTimeout()) {
        return buildErrorResult(
          latencyMs,
          'TIMEOUT',
          `Model API request timed out after ${input.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS}ms.`,
          { retryable: true }
        );
      }

      if (input.signal?.aborted) {
        return buildErrorResult(
          latencyMs,
          'ABORTED',
          'Model API request was cancelled.',
          { retryable: false }
        );
      }

      const message =
        err instanceof Error ? err.message : 'Network error calling model API.';

      return buildErrorResult(
        latencyMs,
        'NETWORK_ERROR',
        redactSecrets(message, [this.config.apiKey]),
        { retryable: true }
      );
    } finally {
      abortHandle.cleanup();
    }
  }
}
