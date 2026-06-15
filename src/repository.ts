import { randomUUID } from 'node:crypto';
import type { Shipment, ShipmentStatus, TimelineEvent } from './types.js';

export interface ShipmentRepository {
  create(data: Omit<Shipment, 'id' | 'createdAt' | 'updatedAt'>): Promise<Shipment>;
  findById(id: string): Promise<Shipment | null>;
  findByOrderId(orderId: string): Promise<Shipment | null>;
  findByTrackingId(trackingId: string): Promise<Shipment | null>;
  findBySellerId(sellerId: string): Promise<Shipment[]>;
  appendTimeline(id: string, event: TimelineEvent): Promise<Shipment | null>;
  updateStatus(id: string, status: ShipmentStatus): Promise<Shipment | null>;
}

export class InMemoryShipmentRepository implements ShipmentRepository {
  private store   = new Map<string, Shipment>();
  private counter = 2; // seed occupies HC2026000001

  nextTrackingId(): string {
    const year = new Date().getFullYear();
    return `HC${year}${String(++this.counter).padStart(6, '0')}`;
  }

  async create(data: Omit<Shipment, 'id' | 'createdAt' | 'updatedAt'>): Promise<Shipment> {
    const now      = new Date().toISOString();
    const shipment: Shipment = { ...data, id: randomUUID(), createdAt: now, updatedAt: now };
    this.store.set(shipment.id, shipment);
    return shipment;
  }

  async findById(id: string): Promise<Shipment | null> {
    return this.store.get(id) ?? null;
  }

  async findByOrderId(orderId: string): Promise<Shipment | null> {
    for (const s of this.store.values()) {
      if (s.orderId === orderId) return s;
    }
    return null;
  }

  async findByTrackingId(trackingId: string): Promise<Shipment | null> {
    for (const s of this.store.values()) {
      if (s.trackingId === trackingId) return s;
    }
    return null;
  }

  async findBySellerId(sellerId: string): Promise<Shipment[]> {
    return [...this.store.values()].filter(s => s.sellerId === sellerId);
  }

  async appendTimeline(id: string, event: TimelineEvent): Promise<Shipment | null> {
    const existing = this.store.get(id);
    if (!existing) return null;
    const updated: Shipment = {
      ...existing,
      timeline:  [...existing.timeline, event],
      status:    event.status,
      updatedAt: new Date().toISOString(),
    };
    this.store.set(id, updated);
    return updated;
  }

  async updateStatus(id: string, status: ShipmentStatus): Promise<Shipment | null> {
    const existing = this.store.get(id);
    if (!existing) return null;
    const updated: Shipment = { ...existing, status, updatedAt: new Date().toISOString() };
    this.store.set(id, updated);
    return updated;
  }

  // Seed — matches order-002 (in_transit)
  constructor() {
    const now = new Date().toISOString();
    const shipment: Shipment = {
      id: 'ship-001',
      orderId: 'order-002',
      trackingId: 'HC2026000001',
      sellerId: 'seller-103',
      buyerAddress: {
        line1: 'Plot 123', city: 'Hyderabad', district: 'Hyderabad',
        state: 'Telangana', pincode: '500072', lat: 17.485, lng: 78.399,
      },
      deliveryPartner: 'fake',
      driverName: 'Ravi Kumar',
      driverPhone: '+919000099001',
      estimatedDelivery: '2026-06-16',
      status: 'in_transit',
      timeline: [
        { status: 'assigned',  timestamp: '2026-06-12T09:00:00.000Z', note: 'Driver assigned' },
        { status: 'picked_up', timestamp: '2026-06-12T11:00:00.000Z', location: 'Nalgonda', note: 'Picked up from seller' },
        { status: 'in_transit', timestamp: '2026-06-13T08:00:00.000Z', location: 'Hyderabad Hub', note: 'In transit to destination' },
      ],
      createdAt: '2026-06-12T09:00:00.000Z',
      updatedAt: '2026-06-13T08:00:00.000Z',
    };
    this.store.set(shipment.id, shipment);
  }
}
