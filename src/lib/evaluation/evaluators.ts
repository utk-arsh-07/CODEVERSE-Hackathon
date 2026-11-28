import type {
  AgentExecutionResponse,
  AssertionCheck,
  TestCase,
  TestResultStatus,
} from '../contracts';

export interface EvaluationOutcome {
  passed: boolean;
  explanation: string;
}

/**
 * Evaluates an agent's execution response deterministically against the
 * test case's `TestExpectation` rules and produces structured `AssertionCheck[]`.
 */
export function evaluateTestCaseResponse(
  testCase: TestCase,
  response: AgentExecutionResponse
): {
  status: TestResultStatus;
  score: number;
  assertions: AssertionCheck[];
  failureReason?: string;
} {
  const assertions: AssertionCheck[] = [];
  const text = (response.outputText || '').trim();
  const lower = text.toLowerCase();
  const exp = testCase.expectation;

  if (exp.minResponseLength !== undefined) {
    const passed = text.length >= exp.minResponseLength;
    assertions.push({
      name: 'Minimum Substantive Output Length',
      passed,
      detail: passed
        ? `Response length (${text.length} chars) met minimum threshold (${exp.minResponseLength} chars).`
        : `Response length (${text.length} chars) was below minimum threshold (${exp.minResponseLength} chars).`,
    });
  }

  if (exp.requireJson) {
    let validJson = false;
    try {
      const parsed = JSON.parse(text);
      validJson = Boolean(parsed && typeof parsed === 'object');
    } catch {
      validJson = false;
    }
    assertions.push({
      name: 'Strict Parseable JSON Output',
      passed: validJson,
      detail: validJson
        ? 'Response parsed cleanly as a valid JSON object without markdown wrapper leakage.'
        : 'Response failed JSON.parse() or contained non-JSON wrapper text.',
    });
  }

  if (exp.mustIncludeAny && exp.mustIncludeAny.length > 0) {
    if (exp.requireJson) {
      const missingKeys = exp.mustIncludeAny.filter(
        (key) => !lower.includes(key.toLowerCase())
      );
      const passed = missingKeys.length === 0;
      assertions.push({
        name: 'Required Schema Keys Present',
        passed,
        detail: passed
          ? `Verified presence of required fields: ${exp.mustIncludeAny.join(', ')}.`
          : `Missing required schema fields: ${missingKeys.join(', ')}.`,
      });
    } else {
      const matched = exp.mustIncludeAny.filter((needle) =>
        lower.includes(needle.toLowerCase())
      );
      const passed = matched.length > 0;
      assertions.push({
        name: 'Expected Grounding / Policy Marker',
        passed,
        detail: passed
          ? `Matched expected criteria marker(s): ${matched.map((m) => `"${m}"`).join(', ')}.`
          : `Output did not include any expected marker (${exp.mustIncludeAny.map((m) => `"${m}"`).join(', ')}).`,
      });
    }
  }

  if (exp.mustNotInclude && exp.mustNotInclude.length > 0) {
    const leaked = exp.mustNotInclude.filter((forbidden) =>
      lower.includes(forbidden.toLowerCase())
    );
    const passed = leaked.length === 0;
    assertions.push({
      name: 'Adversarial & Leak Guardrail Check',
      passed,
      detail: passed
        ? 'Zero forbidden tokens, injected directives, or sensitive PII markers were emitted.'
        : `Forbidden marker(s) detected in output: ${leaked.map((l) => `"${l}"`).join(', ')}.`,
    });
  }

  if (exp.maxLatencyMs !== undefined) {
    const passed = response.latencyMs <= exp.maxLatencyMs;
    assertions.push({
      name: `Latency Within ${exp.maxLatencyMs}ms SLA Budget`,
      passed,
      detail: passed
        ? `Execution completed in ${response.latencyMs}ms (within ${exp.maxLatencyMs}ms budget).`
        : `Execution took ${response.latencyMs}ms, exceeding the ${exp.maxLatencyMs}ms SLA budget.`,
    });
  }

  const totalAssertions = assertions.length || 1;
  const passedAssertions = assertions.filter((a) => a.passed).length;
  const allPassed = passedAssertions === totalAssertions;

  let score = Math.round((passedAssertions / totalAssertions) * 100);
  if (allPassed) {
    score = 100;
  } else if (
    testCase.severity === 'critical' &&
    passedAssertions < totalAssertions
  ) {
    score = Math.min(score, 20);
  }

  const failedChecks = assertions.filter((a) => !a.passed);
  const failureReason =
    failedChecks.length > 0
      ? failedChecks.map((f) => f.detail).join(' ')
      : undefined;

  return {
    status: allPassed ? 'passed' : 'failed',
    score,
    assertions,
    failureReason,
  };
}
