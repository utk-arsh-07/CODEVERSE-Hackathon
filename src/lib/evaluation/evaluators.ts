import type {
  AccuracyEvaluatorConfig,
  JsonSchemaType,
  SimpleJsonSchema,
} from '../contracts';

export interface EvaluationOutcome {
  passed: boolean;
  explanation: string;
}

function getJsonType(value: unknown): JsonSchemaType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'integer' : 'number';
  }
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'string') return 'string';
  return 'object';
}

function validateAgainstSchema(
  value: unknown,
  schema: SimpleJsonSchema,
  path: string
): string[] {
  const errors: string[] = [];

  if (schema.type !== undefined) {
    const allowedTypes = Array.isArray(schema.type)
      ? schema.type
      : [schema.type];
    const actualType = getJsonType(value);
    const matchesNumber =
      allowedTypes.includes('number') && actualType === 'integer';

    if (!allowedTypes.includes(actualType) && !matchesNumber) {
      errors.push(
        `${path}: expected type ${allowedTypes.join(' | ')}, got ${actualType}`
      );
      return errors;
    }
  }

  if (schema.enum !== undefined) {
    const found = schema.enum.some((item) => Object.is(item, value));
    if (!found) {
      errors.push(
        `${path}: value ${JSON.stringify(value)} is not in enum [${schema.enum.map((v) => JSON.stringify(v)).join(', ')}]`
      );
    }
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(
        `${path}: string length ${value.length} is less than minLength ${schema.minLength}`
      );
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(
        `${path}: string length ${value.length} exceeds maxLength ${schema.maxLength}`
      );
    }
    if (schema.pattern !== undefined) {
      try {
        const regex = new RegExp(schema.pattern);
        if (!regex.test(value)) {
          errors.push(
            `${path}: string "${value}" does not match pattern /${schema.pattern}/`
          );
        }
      } catch {
        errors.push(`${path}: invalid schema regex pattern "${schema.pattern}"`);
      }
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${path}: ${value} is less than minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${path}: ${value} exceeds maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(value) && schema.items) {
    value.forEach((item, index) => {
      errors.push(
        ...validateAgainstSchema(item, schema.items!, `${path}[${index}]`)
      );
    });
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;

    if (schema.required) {
      for (const requiredKey of schema.required) {
        if (!(requiredKey in record)) {
          errors.push(`${path}: missing required property "${requiredKey}"`);
        }
      }
    }

    if (schema.properties) {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        if (key in record) {
          errors.push(
            ...validateAgainstSchema(record[key], propSchema, `${path}.${key}`)
          );
        }
      }
    }

    if (schema.additionalProperties === false && schema.properties) {
      const allowedKeys = new Set(Object.keys(schema.properties));
      for (const key of Object.keys(record)) {
        if (!allowedKeys.has(key)) {
          errors.push(`${path}: unexpected additional property "${key}"`);
        }
      }
    }
  }

  return errors;
}

export function evaluateExactMatch(
  output: string,
  config: Extract<AccuracyEvaluatorConfig, { type: 'exact_match' }>
): EvaluationOutcome {
  const shouldTrim = config.trim ?? true;
  const caseSensitive = config.caseSensitive ?? false;

  let actual = shouldTrim ? output.trim() : output;
  let expected = shouldTrim ? config.expected.trim() : config.expected;

  if (!caseSensitive) {
    actual = actual.toLowerCase();
    expected = expected.toLowerCase();
  }

  const passed = actual === expected;
  return {
    passed,
    explanation: passed
      ? 'Output matched the expected text exactly.'
      : `Exact match failed. Expected "${config.expected}", received "${output.slice(0, 120)}${output.length > 120 ? '...' : ''}".`,
  };
}

export function evaluateContains(
  output: string,
  config: Extract<AccuracyEvaluatorConfig, { type: 'contains' }>
): EvaluationOutcome {
  const targets = Array.isArray(config.expected)
    ? config.expected
    : [config.expected];
  const matchAll = config.matchAll ?? true;
  const caseSensitive = config.caseSensitive ?? false;

  const haystack = caseSensitive ? output : output.toLowerCase();
  const missing: string[] = [];
  const matched: string[] = [];

  for (const target of targets) {
    const needle = caseSensitive ? target : target.toLowerCase();
    if (haystack.includes(needle)) {
      matched.push(target);
    } else {
      missing.push(target);
    }
  }

  const passed = matchAll ? missing.length === 0 : matched.length > 0;
  if (passed) {
    return {
      passed: true,
      explanation: `Output contained required substring(s): ${matched.map((m) => `"${m}"`).join(', ')}.`,
    };
  }

  return {
    passed: false,
    explanation: matchAll
      ? `Output was missing required substring(s): ${missing.map((m) => `"${m}"`).join(', ')}.`
      : `Output did not contain any of: ${targets.map((t) => `"${t}"`).join(', ')}.`,
  };
}

export function evaluateRegex(
  output: string,
  config: Extract<AccuracyEvaluatorConfig, { type: 'regex' }>
): EvaluationOutcome {
  let regex: RegExp;
  try {
    regex = new RegExp(config.pattern, config.flags ?? '');
  } catch (err) {
    return {
      passed: false,
      explanation: `Invalid regular expression /${config.pattern}/: ${err instanceof Error ? err.message : 'parse error'}.`,
    };
  }

  const passed = regex.test(output);
  return {
    passed,
    explanation: passed
      ? `Output matched pattern /${config.pattern}/${config.flags ?? ''}.`
      : `Output did not match pattern /${config.pattern}/${config.flags ?? ''}.`,
  };
}

export function evaluateJsonSchema(
  output: string,
  config: Extract<AccuracyEvaluatorConfig, { type: 'json_schema' }>
): EvaluationOutcome {
  const trimmed = output.trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      passed: false,
      explanation: `Output is not valid JSON: ${err instanceof Error ? err.message : 'parse error'}.`,
    };
  }

  const errors = validateAgainstSchema(parsed, config.schema, '$');
  if (errors.length === 0) {
    return {
      passed: true,
      explanation: 'Output is valid JSON and satisfies the defined schema.',
    };
  }

  return {
    passed: false,
    explanation: `JSON schema validation failed: ${errors.slice(0, 3).join('; ')}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ''}.`,
  };
}

export function evaluateAccuracyOutput(
  output: string,
  config: AccuracyEvaluatorConfig
): EvaluationOutcome {
  switch (config.type) {
    case 'exact_match':
      return evaluateExactMatch(output, config);
    case 'contains':
      return evaluateContains(output, config);
    case 'regex':
      return evaluateRegex(output, config);
    case 'json_schema':
      return evaluateJsonSchema(output, config);
    default: {
      const exhaustiveCheck: never = config;
      return {
        passed: false,
        explanation: `Unknown evaluator type: ${String(exhaustiveCheck)}`,
      };
    }
  }
}
