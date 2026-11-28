import type {
  AgentExecutionInput,
  AgentExecutionResult,
  TokenUsage,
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

export interface HttpAdapterConfig {
  endpointUrl: string;
  systemPrompt?: string;
  headers?: Record<string, string>;
  metadata?: Record<string, unknown>;
}

interface HttpAgentResponseShape {
  output?: unknown;
  usage?: {
    input_tokens?: unknown;
    output_tokens?: unknown;
  };
}

function parseHttpUsage(rawUsage: HttpAgentResponseShape['usage']): TokenUsage {
  if (!rawUsage || typeof rawUsage !== 'object') {
    return unavailableUsage();
  }

  const inputTokens =
    typeof rawUsage.input_tokens === 'number' &&
    Number.isFinite(rawUsage.input_tokens) &&
    rawUsage.input_tokens >= 0
      ? rawUsage.input_tokens
      : null;

  const outputTokens =
    typeof rawUsage.output_tokens === 'number' &&
    Number.isFinite(rawUsage.output_tokens) &&
    rawUsage.output_tokens >= 0
      ? rawUsage.output_tokens
      : null;

  if (inputTokens === null && outputTokens === null) {
    return unavailableUsage();
  }

  const totalTokens =
    inputTokens !== null && outputTokens !== null
      ? inputTokens + outputTokens
      : null;

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    source: 'provider',
  };
}

export class HttpAgentAdapter implements AgentAdapter {
  readonly kind = 'http' as const;
  readonly label: string;
  private readonly config: HttpAdapterConfig;

  constructor(config: HttpAdapterConfig) {
    this.config = config;
    this.label = `HTTP (${config.endpointUrl})`;
  }

  async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
    const start = performance.now();
    const validation = validateExternalAgentUrl(this.config.endpointUrl);

    if (!validation.valid || !validation.url) {
      return buildErrorResult(
        Math.max(0, performance.now() - start),
        'SSRF_BLOCKED',
        validation.reason ?? 'Blocked endpoint URL.',
        { retryable: false }
      );
    }

    const abortHandle = createAbortHandle(
      input.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS,
      input.signal
    );

    const secretValues = Object.values(this.config.headers ?? {});

    try {
      const payload = {
        input: input.input,
        system_prompt: input.systemPrompt ?? this.config.systemPrompt ?? undefined,
        metadata: {
          ...(this.config.metadata ?? {}),
          ...(input.metadata ?? {}),
        },
      };

      const response = await fetch(validation.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.config.headers ?? {}),
        },
        body: JSON.stringify(payload),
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
            `HTTP ${response.status} ${response.statusText}${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`,
            secretValues
          ),
          {
            statusCode: response.status,
            retryable: response.status >= 500 || response.status === 429,
          }
        );
      }

      const rawText = await readResponseTextBounded(response);
      let parsed: HttpAgentResponseShape;
      try {
        parsed = JSON.parse(rawText) as HttpAgentResponseShape;
      } catch {
        return buildErrorResult(
          latencyMs,
          'INVALID_RESPONSE',
          'HTTP endpoint returned invalid JSON.',
          { retryable: false }
        );
      }

      if (!parsed || typeof parsed.output !== 'string') {
        return buildErrorResult(
          latencyMs,
          'INVALID_RESPONSE',
          'HTTP endpoint JSON response must contain a string "output" field.',
          { retryable: false }
        );
      }

      return {
        ok: true,
        output: parsed.output,
        latencyMs,
        usage: parseHttpUsage(parsed.usage),
      };
    } catch (err) {
      const latencyMs = Math.max(0, performance.now() - start);

      if (abortHandle.didTimeout()) {
        return buildErrorResult(
          latencyMs,
          'TIMEOUT',
          `HTTP request timed out after ${input.timeoutMs ?? DEFAULT_EXECUTION_TIMEOUT_MS}ms.`,
          { retryable: true }
        );
      }

      if (input.signal?.aborted) {
        return buildErrorResult(
          latencyMs,
          'ABORTED',
          'HTTP request was cancelled.',
          { retryable: false }
        );
      }

      const message =
        err instanceof Error ? err.message : 'Network error calling HTTP agent.';

      return buildErrorResult(
        latencyMs,
        'NETWORK_ERROR',
        redactSecrets(message, secretValues),
        { retryable: true }
      );
    } finally {
      abortHandle.cleanup();
    }
  }
}
