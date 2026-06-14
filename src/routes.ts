import type { FastifyInstance, FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import type { LogisticsService } from './service.js';
import { createShipmentSchema, updateStatusSchema } from './schemas.js';
import { AppError } from './errors.js';
import type { ShipmentStatus } from './types.js';

function handleError(err: unknown, reply: FastifyReply) {
  if (err instanceof AppError) {
    return reply.status(err.statusCode).send({
      success: false,
      error: { type: err.name, title: err.message, status: err.statusCode },
    });
  }
  if (err instanceof ZodError) {
    return reply.status(400).send({
      success: false,
      error: { type: 'validation_error', title: 'Validation error', status: 400, detail: err.flatten().fieldErrors },
    });
  }
  console.error(err);
  return reply.status(500).send({ success: false, error: { type: 'internal_error', title: 'Internal server error', status: 500 } });
}

export function registerLogisticsRoutes(app: FastifyInstance, service: LogisticsService) {

  // POST /v1/shipments  — called by order-svc / seller when dispatching
  app.post('/v1/shipments', async (request, reply) => {
    try {
      const body     = createShipmentSchema.parse(request.body);
      const shipment = await service.createShipment(body.orderId, body.sellerId, body.buyerAddress);
      return reply.status(201).send({ success: true, data: shipment });
    } catch (err) { return handleError(err, reply); }
  });

  // GET /v1/shipments/:id
  app.get('/v1/shipments/:id', async (request, reply) => {
    try {
      const { id }   = request.params as { id: string };
      const shipment = await service.getShipment(id);
      return reply.send({ success: true, data: shipment });
    } catch (err) { return handleError(err, reply); }
  });

  // GET /v1/shipments?orderId=  OR  ?trackingId=  OR  ?sellerId=
  app.get('/v1/shipments', async (request, reply) => {
    try {
      const { orderId, trackingId, sellerId } = request.query as {
        orderId?: string; trackingId?: string; sellerId?: string;
      };
      if (orderId)     return reply.send({ success: true, data: await service.getByOrderId(orderId) });
      if (trackingId)  return reply.send({ success: true, data: await service.getByTrackingId(trackingId) });
      if (sellerId)    return reply.send({ success: true, data: await service.getBySellerIdList(sellerId) });
      return reply.status(400).send({
        success: false,
        error: { type: 'BadRequestError', title: 'Provide orderId, trackingId, or sellerId query param', status: 400 },
      });
    } catch (err) { return handleError(err, reply); }
  });

  // PATCH /v1/shipments/:id/status  — called by delivery partner webhook / admin
  app.patch('/v1/shipments/:id/status', async (request, reply) => {
    try {
      const { id }   = request.params as { id: string };
      const body     = updateStatusSchema.parse(request.body);
      const shipment = await service.updateStatus(id, body.status as ShipmentStatus, body.location, body.note);
      return reply.send({ success: true, data: shipment });
    } catch (err) { return handleError(err, reply); }
  });
}
