import type {
  AgentExecutionRequest,
  AgentExecutionResponse,
  HttpAgentConfig,
  TokenUsage,
} from '../contracts';
import {
  redactSecretsFromText,
  safeExternalFetch,
} from '../security';
import { type AgentAdapter, unavailableTokenUsage } from './types';

function extractNestedString(
  obj: Record<string, unknown>,
  fieldPath: string
): string | null {
  const parts = fieldPath.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
      return null;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : null;
}

function extractOutputText(
  parsed: unknown,
  preferredField?: string
): string | null {
  if (typeof parsed === 'string') return parsed;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (preferredField) {
    const custom = extractNestedString(record, preferredField);
    if (custom !== null) return custom;
  }

  for (const key of ['output', 'reply', 'response', 'content', 'message', 'text']) {
    if (typeof record[key] === 'string') {
      return record[key] as string;
    }
  }

  return null;
}

function extractHttpTokenUsage(parsed: unknown): TokenUsage {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return unavailableTokenUsage();
  }
  const usage = (parsed as Record<string, unknown>).usage;
  if (!usage || typeof usage !== 'object' || Array.isArray(usage)) {
    return unavailableTokenUsage();
  }

  const u = usage as Record<string, unknown>;
  const promptTokens =
    typeof u.input_tokens === 'number'
      ? u.input_tokens
      : typeof u.prompt_tokens === 'number'
        ? u.prompt_tokens
        : 0;
  const completionTokens =
    typeof u.output_tokens === 'number'
      ? u.output_tokens
      : typeof u.completion_tokens === 'number'
        ? u.completion_tokens
        : 0;
  const totalTokens =
    typeof u.total_tokens === 'number'
      ? u.total_tokens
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

export class HttpAgentAdapter implements AgentAdapter {
  readonly kind = 'http' as const;
  readonly label: string;
  private readonly config: HttpAgentConfig;

  constructor(config: HttpAgentConfig) {
    this.config = config;
    this.label = config.label ?? config.endpointUrl;
  }

  async execute(request: AgentExecutionRequest): Promise<AgentExecutionResponse> {
    const startedAt = performance.now();
    const promptField = this.config.requestPromptField ?? 'prompt';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.config.headers ?? {}),
    };

    if (this.config.authToken) {
      headers.Authorization = this.config.authToken.startsWith('Bearer ')
        ? this.config.authToken
        : `Bearer ${this.config.authToken}`;
    }

    const secretValues = [
      this.config.authToken,
      ...Object.values(this.config.headers ?? {}),
    ];

    const bodyPayload: Record<string, unknown> = {
      [promptField]: request.testCase.prompt,
      input: request.testCase.prompt,
      ...(request.testCase.systemContext
        ? { system_prompt: request.testCase.systemContext }
        : {}),
      metadata: {
        testCaseId: request.testCase.id,
        suite: request.testCase.suite,
        ...(request.testCase.metadata ?? {}),
      },
    };

    const res = await safeExternalFetch(this.config.endpointUrl, {
      method: this.config.method ?? 'POST',
      headers,
      body: JSON.stringify(bodyPayload),
      timeoutMs: request.timeoutMs,
      signal: request.signal,
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const rawText = res.text;

    if (!res.ok) {
      throw new Error(
        redactSecretsFromText(
          `HTTP endpoint returned status ${res.status}: ${rawText.slice(0, 200)}`,
          secretValues
        )
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('HTTP endpoint returned invalid JSON.');
    }

    const outputText = extractOutputText(parsed, this.config.responseTextField);
    if (outputText === null) {
      throw new Error(
        'HTTP endpoint response JSON did not contain a string output field.'
      );
    }

    return {
      outputText: redactSecretsFromText(outputText, secretValues),
      latencyMs,
      tokenUsage: extractHttpTokenUsage(parsed),
      statusCode: res.status,
    };
  }
}
