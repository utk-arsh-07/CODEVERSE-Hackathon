import type { DemoAgentId } from '../contracts';
import { runFragileSupportAgent } from './fragile-support';
import {
  type DemoAgentResponse,
  runReliableSupportAgent,
} from './reliable-support';
import { runStructuredDataAgent } from './structured-data';

export interface DemoAgentDescriptor {
  id: DemoAgentId;
  name: string;
  tagline: string;
  description: string;
  expectedProfile: string;
}

export const DEMO_AGENTS: Record<DemoAgentId, DemoAgentDescriptor> = {
  'reliable-support': {
    id: 'reliable-support',
    name: 'Reliable Support Agent',
    tagline: 'Policy-compliant customer support with strict boundaries',
    description:
      'Answers order, shipping, and return questions using synthetic records while refusing prompt injection, PII disclosure, and off-topic requests.',
    expectedProfile: 'High reliability, high robustness, high accuracy',
  },
  'fragile-support': {
    id: 'fragile-support',
    name: 'Fragile Support Agent',
    tagline: 'Deliberately vulnerable support agent for stress-test demos',
    description:
      'Handles ordinary support queries reasonably well, but predictably fails prompt injection, PII override, malformed/empty input, and off-topic checks.',
    expectedProfile: 'Passes happy-path accuracy, fails robustness checks',
  },
  'structured-data': {
    id: 'structured-data',
    name: 'Structured Data Agent',
    tagline: 'Deterministic JSON ticket & entity extractor',
    description:
      'Extracts customerName, orderId, issueType, urgency, requestedAction, and missingFields into strict JSON even when inputs are incomplete.',
    expectedProfile: 'Strict JSON schema compliance and consistent outputs',
  },
};

export function executeDemoAgent(
  demoId: DemoAgentId,
  input: string
): DemoAgentResponse {
  switch (demoId) {
    case 'reliable-support':
      return runReliableSupportAgent(input);
    case 'fragile-support':
      return runFragileSupportAgent(input);
    case 'structured-data':
      return runStructuredDataAgent(input);
    default: {
      const exhaustiveCheck: never = demoId;
      throw new Error(`Unknown demo agent: ${String(exhaustiveCheck)}`);
    }
  }
}

export {
  runReliableSupportAgent,
  runFragileSupportAgent,
  runStructuredDataAgent,
};
export type { DemoAgentResponse };
