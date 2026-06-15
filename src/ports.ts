// Ports isolate delivery partner API and order-svc callback.
// Swap in server.ts — zero changes to service.ts.

// ── DELIVERY PARTNER PORT ─────────────────────────────────────────────────────

export interface DeliveryPartnerPort {
  assign(orderId: string, pincode: string): Promise<{
    partner:    string;
    driverName: string;
    driverPhone: string;
    eta:        string;   // ISO date
  }>;
}

export class FakeDeliveryProvider implements DeliveryPartnerPort {
  async assign(orderId: string, _pincode: string) {
    console.log(`[LOGISTICS] Assigning driver for ${orderId}`);
    const eta = new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    return {
      partner:     'fake',
      driverName:  'Ravi Kumar',
      driverPhone: '+919000099001',
      eta,
    };
  }
}

// Real: swap for DelhiveryDeliveryProvider using Delhivery API
// export class DelhiveryDeliveryProvider implements DeliveryPartnerPort { ... }

// ── ORDER-SVC CALLBACK PORT ───────────────────────────────────────────────────

export interface OrderCallbackPort {
  setTrackingInfo(orderId: string, trackingId: string, estimatedDelivery: string): Promise<void>;
  notifyDelivered(orderId: string): Promise<void>;
  notifyFailed(orderId: string): Promise<void>;
}

export class FakeOrderCallback implements OrderCallbackPort {
  async setTrackingInfo(orderId: string, trackingId: string, estimatedDelivery: string): Promise<void> {
    console.log(`[ORDER-CALLBACK] setTracking ${orderId} → ${trackingId} eta=${estimatedDelivery}`);
  }
  async notifyDelivered(orderId: string): Promise<void> {
    console.log(`[ORDER-CALLBACK] delivered ${orderId}`);
  }
  async notifyFailed(orderId: string): Promise<void> {
    console.log(`[ORDER-CALLBACK] delivery_failed ${orderId}`);
  }
}

export class HttpOrderCallback implements OrderCallbackPort {
  constructor(private baseUrl: string) {}

  async setTrackingInfo(orderId: string, trackingId: string, estimatedDelivery: string): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/v1/orders/${orderId}/tracking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackingId, estimatedDelivery }),
      });
    } catch { console.error(`[ORDER-CALLBACK] Failed setTracking for ${orderId}`); }
  }

  async notifyDelivered(orderId: string): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/v1/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'delivered' }),
      });
    } catch { console.error(`[ORDER-CALLBACK] Failed notifyDelivered for ${orderId}`); }
  }

  async notifyFailed(orderId: string): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/v1/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Delivery attempt failed' }),
      });
    } catch { console.error(`[ORDER-CALLBACK] Failed notifyFailed for ${orderId}`); }
  }
}
