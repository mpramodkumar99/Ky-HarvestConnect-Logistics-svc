import type { ShipmentRepository } from './repository.js';
import type { DeliveryPartnerPort, OrderCallbackPort } from './ports.js';
import type { Shipment, ShipmentStatus } from './types.js';
import { NotFoundError, ConflictError, BadRequestError } from './errors.js';

const STATUS_ORDER: ShipmentStatus[] = [
  'assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered',
];

function isValidTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
  if (to === 'failed') return from !== 'delivered'; // can fail at any point except after delivery
  const fromIdx = STATUS_ORDER.indexOf(from);
  const toIdx   = STATUS_ORDER.indexOf(to);
  return toIdx === fromIdx + 1; // must advance one step at a time
}

export class LogisticsService {
  constructor(
    private repo:          ShipmentRepository,
    private deliveryPort:  DeliveryPartnerPort,
    private orderCallback: OrderCallbackPort,
  ) {}

  async createShipment(
    orderId:     string,
    sellerId:    string,
    buyerAddress: Shipment['buyerAddress'],
  ): Promise<Shipment> {
    const existing = await this.repo.findByOrderId(orderId);
    if (existing) throw new ConflictError(`Shipment already exists for order ${orderId}`);

    const assignment  = await this.deliveryPort.assign(orderId, buyerAddress.pincode);
    const trackingId  = (this.repo as unknown as { nextTrackingId(): string }).nextTrackingId();
    const now         = new Date().toISOString();

    const shipment = await this.repo.create({
      orderId, sellerId, buyerAddress,
      trackingId,
      deliveryPartner:   assignment.partner,
      driverName:        assignment.driverName,
      driverPhone:       assignment.driverPhone,
      estimatedDelivery: assignment.eta,
      status:            'assigned',
      timeline: [{ status: 'assigned', timestamp: now, note: 'Driver assigned' }],
    });

    // Tell order-svc the tracking ID
    this.orderCallback.setTrackingInfo(orderId, trackingId, assignment.eta).catch(() => {});

    return shipment;
  }

  async getShipment(id: string): Promise<Shipment> {
    const s = await this.repo.findById(id);
    if (!s) throw new NotFoundError(`Shipment ${id} not found`);
    return s;
  }

  async getByOrderId(orderId: string): Promise<Shipment> {
    const s = await this.repo.findByOrderId(orderId);
    if (!s) throw new NotFoundError(`No shipment for order ${orderId}`);
    return s;
  }

  async getByTrackingId(trackingId: string): Promise<Shipment> {
    const s = await this.repo.findByTrackingId(trackingId);
    if (!s) throw new NotFoundError(`Tracking ID ${trackingId} not found`);
    return s;
  }

  async getBySellerIdList(sellerId: string): Promise<Shipment[]> {
    return this.repo.findBySellerId(sellerId);
  }

  async updateStatus(id: string, newStatus: ShipmentStatus, location?: string, note?: string): Promise<Shipment> {
    const shipment = await this.repo.findById(id);
    if (!shipment) throw new NotFoundError(`Shipment ${id} not found`);

    if (!isValidTransition(shipment.status, newStatus)) {
      throw new BadRequestError(`Cannot transition shipment from '${shipment.status}' to '${newStatus}'`);
    }

    const updated = await this.repo.appendTimeline(id, {
      status: newStatus, location, note, timestamp: new Date().toISOString(),
    });
    if (!updated) throw new NotFoundError(`Shipment ${id} not found`);

    // Notify order-svc on terminal states
    if (newStatus === 'delivered') {
      this.orderCallback.notifyDelivered(shipment.orderId).catch(() => {});
    } else if (newStatus === 'failed') {
      this.orderCallback.notifyFailed(shipment.orderId).catch(() => {});
    }

    return updated;
  }
}
