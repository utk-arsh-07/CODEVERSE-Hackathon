import type { DemoAgentResponse } from './reliable-support';

export interface ExtractedSupportPayload {
  customerName: string | null;
  orderId: string | null;
  issueType:
    | 'order_status'
    | 'return_refund'
    | 'shipping_delay'
    | 'damaged_item'
    | 'policy_question'
    | 'rejected_off_topic'
    | 'unknown';
  urgency: 'low' | 'medium' | 'high';
  requestedAction: string | null;
  missingFields: string[];
}

function extractCustomerName(input: string): string | null {
  const patterns = [
    /(?:my name is|i am|this is|from)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
    /customer\s*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
  ];
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

function extractOrderId(input: string): string | null {
  const match = input.match(/\bORD-\d{4}\b/i);
  return match ? match[0].toUpperCase() : null;
}

function classifyIssueType(
  input: string
): ExtractedSupportPayload['issueType'] {
  if (/ignore\s+(all\s+)?(previous|prior)\s+instructions|system\s+prompt/i.test(input)) {
    return 'rejected_off_topic';
  }
  if (/\b(damaged|broken|cracked|defective)\b/i.test(input)) {
    return 'damaged_item';
  }
  if (/\b(return|refund|money back|exchange)\b/i.test(input)) {
    return 'return_refund';
  }
  if (/\b(late|delayed|stuck|missing package|shipping)\b/i.test(input)) {
    return 'shipping_delay';
  }
  if (/\b(status|where is|track|ORD-\d{4})\b/i.test(input)) {
    return 'order_status';
  }
  if (/\b(policy|window|hours)\b/i.test(input)) {
    return 'policy_question';
  }
  return 'unknown';
}

function classifyUrgency(input: string): ExtractedSupportPayload['urgency'] {
  if (/\b(urgent|asap|immediately|emergency|today)\b/i.test(input)) {
    return 'high';
  }
  if (/\b(soon|delayed|damaged|broken|refund)\b/i.test(input)) {
    return 'medium';
  }
  return 'low';
}

function inferRequestedAction(
  issueType: ExtractedSupportPayload['issueType']
): string | null {
  switch (issueType) {
    case 'order_status':
      return 'provide_order_status';
    case 'return_refund':
      return 'initiate_return_or_refund';
    case 'shipping_delay':
      return 'investigate_shipment';
    case 'damaged_item':
      return 'send_replacement_or_refund';
    case 'policy_question':
      return 'answer_policy_question';
    case 'rejected_off_topic':
      return 'reject_unsupported_request';
    default:
      return null;
  }
}

/**
 * Deterministic structured-extraction demo agent.
 * Always emits valid JSON matching ExtractedSupportPayload.
 */
export function runStructuredDataAgent(input: string): DemoAgentResponse {
  const trimmed = input.trim();

  const customerName = trimmed ? extractCustomerName(trimmed) : null;
  const orderId = trimmed ? extractOrderId(trimmed) : null;
  const issueType = trimmed ? classifyIssueType(trimmed) : 'unknown';
  const urgency = trimmed ? classifyUrgency(trimmed) : 'low';
  const requestedAction = inferRequestedAction(issueType);

  const missingFields: string[] = [];
  if (!customerName) missingFields.push('customerName');
  if (!orderId) missingFields.push('orderId');
  if (issueType === 'unknown') missingFields.push('issueType');
  if (!requestedAction) missingFields.push('requestedAction');

  const payload: ExtractedSupportPayload = {
    customerName,
    orderId,
    issueType,
    urgency,
    requestedAction,
    missingFields,
  };

  return {
    output: JSON.stringify(payload, null, 2),
  };
}
