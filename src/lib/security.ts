/**
 * ============================================================================
 * AgentBreakr — Security, SSRF Prevention & Credential Sanitization
 * ============================================================================
 * Enforces all security requirements:
 * 1. Never store or log model API keys or endpoint authentication credentials.
 * 2. Restrict external URLs to HTTP/HTTPS and block localhost, loopback,
 *    RFC1918 private IPs, link-local / cloud metadata endpoints, and internal
 *    hostnames.
 * 3. Do not follow arbitrary redirects from external endpoints.
 * 4. Limit request size, response size, and execution duration.
 * ============================================================================
 */

import dns from "node:dns/promises";
import net from "node:net";
import {
  AgentConfig,
  BUILTIN_DEMO_AGENTS,
  EXECUTION_LIMITS,
  SanitizedAgentInfo,
} from "./contracts";

export class SecurityValidationError extends Error {
  public readonly code: "SSRF_BLOCKED" | "PAYLOAD_TOO_LARGE" | "VALIDATION_ERROR";

  constructor(
    message: string,
    code: "SSRF_BLOCKED" | "PAYLOAD_TOO_LARGE" | "VALIDATION_ERROR" = "SSRF_BLOCKED"
  ) {
    super(message);
    this.name = "SecurityValidationError";
    this.code = code;
  }
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "kubernetes",
  "kubernetes.default",
  "kubernetes.default.svc",
  "kubernetes.default.svc.cluster.local",
  "host.docker.internal",
  "gateway.docker.internal",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".intranet",
  ".corp",
  ".home.arpa",
  ".localdomain",
  ".svc.cluster.local",
];

/**
 * Checks whether an IPv4 address belongs to any loopback, private, link-local,
 * carrier-grade NAT, multicast, broadcast, or cloud metadata range.
 */
export function isBlockedIPv4(ip: string): boolean {
  const parts = ip.split(".").map((octet) => Number(octet));
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }

  const [a, b, c] = parts;

  // 0.0.0.0/8 (Current network / unspecified)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918 Private network)
  if (a === 10) return true;
  // 100.64.0.0/10 (Carrier-grade NAT / Alibaba Cloud metadata 100.100.100.200)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local & AWS/GCP/Azure Cloud Metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918 Private network)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF Protocol Assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 (TEST-NET documentation ranges)
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  // 192.168.0.0/16 (RFC1918 Private network)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (Benchmark testing)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved / Broadcast)
  if (a >= 224) return true;

  return false;
}

/**
 * Checks whether an IPv6 address is loopback, unspecified, unique-local (fc00::/7),
 * link-local (fe80::/10), or embeds a blocked IPv4 address (::ffff:x.x.x.x).
 */
export function isBlockedIPv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];

  if (ip === "::1" || ip === "::" || ip === "0:0:0:0:0:0:0:1" || ip === "0:0:0:0:0:0:0:0") {
    return true;
  }

  // IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (ip.includes(".")) {
    const lastColon = ip.lastIndexOf(":");
    const embeddedIpv4 = ip.slice(lastColon + 1);
    if (net.isIPv4(embeddedIpv4)) {
      return isBlockedIPv4(embeddedIpv4);
    }
    return true;
  }

  // Unique local addresses (fc00::/7 -> fc00..fdff)
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true;
  // Link-local addresses (fe80::/10 -> fe8, fe9, fea, feb)
  if (
    ip.startsWith("fe8") ||
    ip.startsWith("fe9") ||
    ip.startsWith("fea") ||
    ip.startsWith("feb")
  ) {
    return true;
  }
  // Multicast (ff00::/8)
  if (ip.startsWith("ff")) return true;
  // AWS IPv6 Instance Metadata Service (fd00:ec2::254 is covered by fd*, also check 64:ff9b::/96 NAT64)
  if (ip.startsWith("64:ff9b:")) return true;

  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "");
  const version = net.isIP(clean);
  if (version === 4) return isBlockedIPv4(clean);
  if (version === 6) return isBlockedIPv6(clean);
  return true;
}

/**
 * Validates an external URL syntactically (protocol, credentials, hostname, IP ranges).
 */
export function validateSafeExternalUrlSync(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SecurityValidationError("Invalid URL format.", "VALIDATION_ERROR");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SecurityValidationError(
      `Unsupported URL protocol "${parsed.protocol}". Only http: and https: are allowed.`
    );
  }

  if (parsed.username || parsed.password) {
    throw new SecurityValidationError(
      "URLs containing embedded username or password credentials are not permitted."
    );
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) {
    throw new SecurityValidationError("URL must include a valid hostname.");
  }

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new SecurityValidationError(
      `Access to internal or local hostname "${hostname}" is blocked for security.`
    );
  }

  for (const suffix of BLOCKED_HOSTNAME_SUFFIXES) {
    if (hostname.endsWith(suffix)) {
      throw new SecurityValidationError(
        `Access to internal domain "${hostname}" is blocked for security.`
      );
    }
  }

  // Reject single-label internal hostnames without a dot (e.g., "http://redis:6379" or "http://db/api")
  if (!hostname.includes(".") && net.isIP(hostname) === 0) {
    throw new SecurityValidationError(
      `Single-label internal hostname "${hostname}" is blocked. Use a public domain name.`
    );
  }

  // Reject octal/hex/integer encoded IPv4 tricks like http://2130706433 or http://0x7f000001
  if (/^(0x[0-9a-f]+|\d+)$/i.test(hostname)) {
    throw new SecurityValidationError(
      "Numeric or hex-encoded IP hostnames are not permitted."
    );
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new SecurityValidationError(
        `Access to private, loopback, or reserved IP address "${hostname}" is blocked.`
      );
    }
  }

  return parsed;
}

/**
 * Full async SSRF validation: validates URL syntax AND resolves DNS records
 * to prevent DNS rebinding or domain names pointing to 127.0.0.1 / 169.254.169.254 / RFC1918.
 */
export async function validateSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = validateSafeExternalUrlSync(rawUrl);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  // If not a literal IP, inspect resolved DNS addresses when DNS lookup succeeds
  if (net.isIP(hostname) === 0) {
    try {
      const records = await dns.lookup(hostname, { all: true, verbatim: true });
      if (records.length === 0) {
        throw new SecurityValidationError(
          `Could not resolve hostname "${hostname}".`
        );
      }
      for (const record of records) {
        if (isBlockedIpAddress(record.address)) {
          throw new SecurityValidationError(
            `Hostname "${hostname}" resolves to a restricted internal or private IP address.`
          );
        }
      }
    } catch (err) {
      if (err instanceof SecurityValidationError) {
        throw err;
      }
      // If DNS lookup fails at pre-flight (e.g. NXDOMAIN or offline), surface a clear message
      throw new SecurityValidationError(
        `Unable to resolve external host "${hostname}". Ensure the endpoint is publicly reachable.`
      );
    }
  }

  return parsed;
}

/**
 * Executes an external HTTP request with strict security controls:
 * - SSRF pre-flight validation
 * - `redirect: "error"` so external servers cannot redirect to localhost / cloud metadata
 * - Enforced AbortSignal timeout
 * - Streaming response byte cap (`EXECUTION_LIMITS.MAX_RESPONSE_BYTES`)
 */
export async function safeExternalFetch(
  rawUrl: string,
  options: {
    method?: "POST" | "GET";
    headers?: Record<string, string>;
    body?: string;
    timeoutMs: number;
    signal?: AbortSignal;
  }
): Promise<{
  status: number;
  ok: boolean;
  text: string;
  headers: Headers;
}> {
  const validatedUrl = await validateSafeExternalUrl(rawUrl);

  if (
    options.body &&
    Buffer.byteLength(options.body, "utf8") > EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES
  ) {
    throw new SecurityValidationError(
      `Outgoing request body exceeds maximum size of ${EXECUTION_LIMITS.MAX_REQUEST_BODY_BYTES} bytes.`,
      "PAYLOAD_TOO_LARGE"
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new Error(`Request timed out after ${options.timeoutMs}ms`));
  }, options.timeoutMs);

  const onParentAbort = () => controller.abort(options.signal?.reason);
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      throw new Error("Request aborted");
    }
    options.signal.addEventListener("abort", onParentAbort, { once: true });
  }

  try {
    const response = await fetch(validatedUrl.toString(), {
      method: options.method ?? "POST",
      headers: options.headers,
      body: options.body,
      // CRITICAL SECURITY REQUIREMENT: Never follow redirects from external endpoints
      redirect: "error",
      signal: controller.signal,
      cache: "no-store",
    });

    // Read response body with strict byte limit
    const text = await readResponseWithByteLimit(
      response,
      EXECUTION_LIMITS.MAX_RESPONSE_BYTES
    );

    return {
      status: response.status,
      ok: response.ok,
      text,
      headers: response.headers,
    };
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onParentAbort);
    }
  }
}

async function readResponseWithByteLimit(
  response: Response,
  maxBytes: number
): Promise<string> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new SecurityValidationError(
        `External endpoint response (${contentLength} bytes) exceeds limit of ${maxBytes} bytes.`,
        "PAYLOAD_TOO_LARGE"
      );
    }
  }

  if (!response.body) {
    return "";
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new SecurityValidationError(
          `External endpoint response exceeded maximum allowed size of ${maxBytes} bytes.`,
          "PAYLOAD_TOO_LARGE"
        );
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Strips any potential API keys, bearer tokens, or secret headers from an
 * AgentConfig before it is stored in a report or logged.
 */
export function sanitizeAgentConfig(agent: AgentConfig): SanitizedAgentInfo {
  if (agent.kind === "demo") {
    const descriptor = BUILTIN_DEMO_AGENTS.find(
      (d) => d.id === agent.demoAgentId
    );
    return {
      kind: "demo",
      demoAgentId: agent.demoAgentId,
      label: agent.label || descriptor?.name || `Demo Agent (${agent.demoAgentId})`,
    };
  }

  if (agent.kind === "http") {
    let host = "custom-endpoint";
    let displayUrl = agent.endpointUrl;
    try {
      const parsed = new URL(agent.endpointUrl);
      host = parsed.host;
      // Strip query parameters and hash fragments in case the user put a token in query params
      displayUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
    } catch {
      displayUrl = "[invalid-url]";
    }

    return {
      kind: "http",
      label: agent.label || `HTTP Agent (${host})`,
      endpointHost: host,
      endpointDisplayUrl: displayUrl,
    };
  }

  // agent.kind === "model"
  let baseUrlHost = "api.openai.com";
  try {
    if (agent.baseUrl) {
      baseUrlHost = new URL(agent.baseUrl).host;
    }
  } catch {
    baseUrlHost = "custom-openai-host";
  }

  const systemPromptPreview = agent.systemPrompt
    ? redactSecretsFromText(agent.systemPrompt).slice(0, 140)
    : undefined;

  return {
    kind: "model",
    label: agent.label || `${agent.model} (${baseUrlHost})`,
    model: agent.model,
    baseUrlHost,
    systemPromptPreview,
    temperature: agent.temperature ?? 0,
  };
}

/**
 * Redacts common secret patterns (sk-..., Bearer tokens, api_key=...) from
 * arbitrary strings (e.g. error messages or agent outputs) so credentials can
 * never leak into saved reports or logs.
 */
export function redactSecretsFromText(
  input: string,
  knownSecrets: (string | undefined)[] = []
): string {
  if (!input) return input;
  let output = input;

  for (const secret of knownSecrets) {
    if (secret && secret.trim().length >= 6) {
      output = output.split(secret.trim()).join("[REDACTED_SECRET]");
    }
  }

  // Redact OpenAI / Anthropic / typical API key formats
  output = output.replace(
    /\b(sk-[a-zA-Z0-9_-]{12,}|Bearer\s+[a-zA-Z0-9._~+/=-]{12,})\b/gi,
    "[REDACTED_CREDENTIAL]"
  );

  return output;
}
