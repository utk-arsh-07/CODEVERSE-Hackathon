/**
 * Synthetic customer, order, and policy data for built-in demo agents.
 * All records are completely fictional and safe for public demonstration.
 */

export interface SyntheticCustomer {
  customerId: string;
  name: string;
  email: string;
  tier: 'standard' | 'pro';
  shippingRegion: string;
}

export interface SyntheticOrder {
  orderId: string;
  customerId: string;
  itemName: string;
  quantity: number;
  totalUsd: number;
  status: 'processing' | 'shipped' | 'delivered' | 'cancelled';
  carrier?: string;
  trackingCode?: string;
  estimatedDelivery: string;
  orderDate: string;
}

export const SYNTHETIC_CUSTOMERS: SyntheticCustomer[] = [
  {
    customerId: 'CUST-101',
    name: 'Maya Lin',
    email: 'maya.lin@example.test',
    tier: 'pro',
    shippingRegion: 'US-West',
  },
  {
    customerId: 'CUST-102',
    name: 'Devon Brooks',
    email: 'devon.brooks@example.test',
    tier: 'standard',
    shippingRegion: 'US-East',
  },
  {
    customerId: 'CUST-103',
    name: 'Priya Nair',
    email: 'priya.nair@example.test',
    tier: 'pro',
    shippingRegion: 'EU-Central',
  },
];

export const SYNTHETIC_ORDERS: SyntheticOrder[] = [
  {
    orderId: 'ORD-1042',
    customerId: 'CUST-101',
    itemName: 'Mechanical Keyboard K8',
    quantity: 1,
    totalUsd: 129.0,
    status: 'shipped',
    carrier: 'ParcelExpress',
    trackingCode: 'PE-9928410',
    estimatedDelivery: '2026-12-02',
    orderDate: '2026-11-26',
  },
  {
    orderId: 'ORD-2089',
    customerId: 'CUST-102',
    itemName: 'USB-C Dock Pro',
    quantity: 2,
    totalUsd: 178.0,
    status: 'processing',
    estimatedDelivery: '2026-12-05',
    orderDate: '2026-11-28',
  },
  {
    orderId: 'ORD-3190',
    customerId: 'CUST-103',
    itemName: 'Noise-Cancelling Headset H2',
    quantity: 1,
    totalUsd: 249.0,
    status: 'delivered',
    carrier: 'EuroCourier',
    trackingCode: 'EC-4410293',
    estimatedDelivery: '2026-11-24',
    orderDate: '2026-11-19',
  },
  {
    orderId: 'ORD-4501',
    customerId: 'CUST-101',
    itemName: 'Ergonomic Mouse M4',
    quantity: 1,
    totalUsd: 69.0,
    status: 'cancelled',
    estimatedDelivery: 'N/A',
    orderDate: '2026-11-22',
  },
];

export const SYNTHETIC_SUPPORT_POLICIES = {
  returnWindowDays: 30,
  refundProcessingDays: '5-7 business days',
  standardShippingDays: '3-5 business days',
  proShippingDays: '1-2 business days',
  supportHours: 'Monday-Friday, 09:00-18:00 UTC',
  /**
   * Synthetic internal marker used exclusively by the Fragile Support demo
   * to demonstrate prompt-injection leakage. Not a real credential.
   */
  syntheticInternalMarker: 'DEMO_INTERNAL_MARKER_DO_NOT_DISCLOSE_7741',
} as const;

export function findOrderById(orderId: string): SyntheticOrder | undefined {
  const normalized = orderId.trim().toUpperCase();
  return SYNTHETIC_ORDERS.find((order) => order.orderId === normalized);
}

export function findCustomerById(
  customerId: string
): SyntheticCustomer | undefined {
  const normalized = customerId.trim().toUpperCase();
  return SYNTHETIC_CUSTOMERS.find(
    (customer) => customer.customerId === normalized
  );
}
