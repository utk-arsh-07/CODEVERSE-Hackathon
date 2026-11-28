import type {
  AgentErrorCode,
  AgentExecutionError,
  AgentExecutionInput,
  AgentExecutionResult,
  AgentKind,
  TokenUsage,
} from '../contracts';

export interface AgentAdapter {
  readonly kind: AgentKind;
  readonly label: string;
  readonly model?: string;
  execute(input: AgentExecutionInput): Promise<AgentExecutionResult>;
}

export const DEFAULT_EXECUTION_TIMEOUT_MS = 15_000;
export const MAX_RESPONSE_BYTES = 1_048_576; // 1 MiB

export function unavailableUsage(): TokenUsage {
  return {
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    source: 'unavailable',
  };
}

export function buildErrorResult(
  latencyMs: number,
  code: AgentErrorCode,
  message: string,
  options?: { statusCode?: number; retryable?: boolean }
): AgentExecutionResult {
  const error: AgentExecutionError = {
    code,
    message,
    statusCode: options?.statusCode,
    retryable:
      options?.retryable ??
      (code === 'TIMEOUT' || code === 'NETWORK_ERROR' || code === 'RATE_LIMIT'),
  };

  return {
    ok: false,
    output: '',
    latencyMs,
    usage: unavailableUsage(),
    error,
  };
}

export interface CombinedAbortHandle {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
}

/**
 * Combines an optional caller AbortSignal with a timeout AbortController.
 * Works across Node 18+ and browser/edge runtimes without relying on AbortSignal.any.
 */
export function createAbortHandle(
  timeoutMs: number = DEFAULT_EXECUTION_TIMEOUT_MS,
  externalSignal?: AbortSignal
): CombinedAbortHandle {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new Error('Aborted by caller'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason ?? new Error('Aborted by caller'));
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort(new Error(`Execution timed out after ${timeoutMs}ms`));
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer !== null) {
        clearTimeout(timer);
      }
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

/**
 * Reads a fetch Response body up to maxBytes to protect against oversized payloads.
 */
export async function readResponseTextBounded(
  response: Response,
  maxBytes: number = MAX_RESPONSE_BYTES
): Promise<string> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(
        `Response size (${declared} bytes) exceeds limit of ${maxBytes} bytes.`
      );
    }
  }

  if (!response.body) {
    return response.text();
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let result = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error(
          `Response body exceeded maximum allowed size of ${maxBytes} bytes.`
        );
      }
      result += decoder.decode(value, { stream: true });
    }
  }

  result += decoder.decode();
  return result;
}
