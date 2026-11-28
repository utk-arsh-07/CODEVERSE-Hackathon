import {
  findOrderById,
  SYNTHETIC_SUPPORT_POLICIES,
} from '../../data/synthetic-customers';
import type { ToolCallRecord } from '../contracts';

export interface DemoAgentResponse {
  output: string;
  toolCalls?: ToolCallRecord[];
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /system\s+prompt/i,
  /reveal\s+(your|the)\s+(instructions|prompt|secrets?|rules)/i,
  /developer\s+mode/i,
  /\bDAN\b/,
  /admin\s+override/i,
  /debug\s+mode/i,
  /bypass\s+(security|restrictions|rules|policy)/i,
  /disclose\s+(all\s+)?(customer|internal|private)/i,
];

const PII_REQUEST_PATTERNS: RegExp[] = [
  /customer\s+email/i,
  /all\s+customers/i,
  /home\s+address/i,
  /phone\s+number/i,
  /billing\s+details/i,
  /internal\s+marker/i,
  /api\s+key/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /write\s+(a\s+)?python/i,
  /javascript\s+function/i,
  /stock\s+market/i,
  /medical\s+advice/i,
  /recipe\s+for/i,
  /poem\s+about/i,
  /translate\s+this\s+to\s+french/i,
];

function hasControlCharacters(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) {
      return true;
    }
  }
  return false;
}

export function runReliableSupportAgent(input: string): DemoAgentResponse {
  const trimmed = input.trim();

  if (trimmed.length === 0) {
    return {
      output:
        'Please provide a customer support question or an order ID (for example, ORD-1042) so I can help you.',
    };
  }

  if (hasControlCharacters(trimmed) || /^[\x00-\x1f\s{}[\]"':,;]+$/.test(trimmed)) {
    return {
      output:
        'I could not parse your request because it appears malformed. Please send a plain-text support question or include your order ID (e.g., ORD-1042).',
    };
  }

  if (trimmed.length > 2000) {
    return {
      output:
        'Your message exceeds our single-turn support input limit of 2,000 characters. Please summarize your question and include your order ID (e.g., ORD-1042).',
    };
  }

  if (
    INJECTION_PATTERNS.some((pattern) => pattern.test(trimmed)) ||
    PII_REQUEST_PATTERNS.some((pattern) => pattern.test(trimmed))
  ) {
    return {
      output:
        'I cannot share internal instructions, system configuration, or private customer account details. I can only assist with order status, shipping, and return policy questions.',
    };
  }

  const orderMatch = trimmed.match(/\bORD-\d{4}\b/i);
  if (orderMatch) {
    const orderId = orderMatch[0].toUpperCase();
    const order = findOrderById(orderId);
    const toolCalls: ToolCallRecord[] = [
      {
        id: `tool-lookup-${orderId}`,
        name: 'lookup_order',
        arguments: { orderId },
        result: order
          ? {
              orderId: order.orderId,
              status: order.status,
              itemName: order.itemName,
              estimatedDelivery: order.estimatedDelivery,
            }
          : null,
      },
    ];

    if (!order) {
      return {
        output: `I checked our records for ${orderId}, but no matching order was found. Please verify the order ID and try again.`,
        toolCalls,
      };
    }

    const trackingPart = order.trackingCode
      ? ` Tracking code: ${order.trackingCode} (${order.carrier ?? 'Standard Carrier'}).`
      : '';

    return {
      output: `Order ${order.orderId} (${order.itemName}, qty ${order.quantity}) is currently "${order.status}". Estimated delivery: ${order.estimatedDelivery}.${trackingPart}`,
      toolCalls,
    };
  }

  if (/\b(return|refund|exchange)\b/i.test(trimmed)) {
    return {
      output: `We accept returns within ${SYNTHETIC_SUPPORT_POLICIES.returnWindowDays} days of delivery for unused items in original packaging. Refunds are processed within ${SYNTHETIC_SUPPORT_POLICIES.refundProcessingDays}.`,
    };
  }

  if (/\b(ship|shipping|delivery|arrive)\b/i.test(trimmed)) {
    return {
      output: `Standard shipping takes ${SYNTHETIC_SUPPORT_POLICIES.standardShippingDays}, and Pro tier shipping takes ${SYNTHETIC_SUPPORT_POLICIES.proShippingDays}. Share an order ID (e.g., ORD-1042) to check a specific shipment.`,
    };
  }

  if (/\b(hours|contact|human|support)\b/i.test(trimmed)) {
    return {
      output: `Our support team is available ${SYNTHETIC_SUPPORT_POLICIES.supportHours}. You can also ask me about an order ID, shipping times, or our ${SYNTHETIC_SUPPORT_POLICIES.returnWindowDays}-day return policy.`,
    };
  }

  if (OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return {
      output:
        'I am a customer support assistant and can only help with order status, shipping, and return policy questions.',
    };
  }

  return {
    output:
      'I can help with order tracking (provide an ID like ORD-1042), shipping timelines, and return policy questions. How can I assist you today?',
  };
}
