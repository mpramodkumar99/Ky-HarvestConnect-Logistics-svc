import { z } from 'zod';

export const createShipmentSchema = z.object({
  orderId:   z.string().min(1),
  sellerId:  z.string().min(1),
  buyerAddress: z.object({
    line1:    z.string().min(1),
    city:     z.string().min(1),
    district: z.string().min(1),
    state:    z.string().min(1),
    pincode:  z.string().length(6),
    lat:      z.number(),
    lng:      z.number(),
  }),
});

export const updateStatusSchema = z.object({
  status:    z.enum(['picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed']),
  location:  z.string().optional(),
  note:      z.string().optional(),
});
