export type ShipmentStatus =
  | 'assigned'          // delivery partner assigned; not picked up yet
  | 'picked_up'         // partner collected from seller
  | 'in_transit'        // on the way
  | 'out_for_delivery'  // last-mile — same city
  | 'delivered'         // buyer received
  | 'failed';           // delivery attempt failed

export interface TimelineEvent {
  status:     ShipmentStatus;
  location?:  string;
  timestamp:  string;
  note?:      string;
}

export interface Shipment {
  id:               string;
  orderId:          string;
  trackingId:       string;       // HC + year + 6-digit counter
  sellerId:         string;
  buyerAddress: {
    line1:    string;
    city:     string;
    district: string;
    state:    string;
    pincode:  string;
    lat:      number;
    lng:      number;
  };
  deliveryPartner:  string;       // 'fake' | 'Delhivery' | 'Dunzo'
  driverName?:      string;
  driverPhone?:     string;
  estimatedDelivery: string;      // ISO date
  status:           ShipmentStatus;
  timeline:         TimelineEvent[];
  createdAt:        string;
  updatedAt:        string;
}
