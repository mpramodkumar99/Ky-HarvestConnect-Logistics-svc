import Fastify from 'fastify';
import cors from '@fastify/cors';
import { InMemoryShipmentRepository } from './repository.js';
import { FakeDeliveryProvider, FakeOrderCallback, HttpOrderCallback } from './ports.js';
import { LogisticsService } from './service.js';
import { registerLogisticsRoutes } from './routes.js';

async function start() {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  // ── Dependency wiring ─────────────────────────────────────────────────────
  const shipmentRepo = new InMemoryShipmentRepository();           // → PostgresShipmentRepository
  const deliveryPort = new FakeDeliveryProvider();                 // → DelhiveryDeliveryProvider
  const orderCallback = process.env['ORDER_SVC_URL']
    ? new HttpOrderCallback(process.env['ORDER_SVC_URL'])          // → live order-svc
    : new FakeOrderCallback();                                     // → dev console log

  const service = new LogisticsService(shipmentRepo, deliveryPort, orderCallback);
  registerLogisticsRoutes(app, service);

  app.get('/health', async () => ({ status: 'ok', service: 'logistics-svc' }));

  const PORT = 3006;
  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`logistics-svc running on http://localhost:${PORT}`);
}

start().catch((err) => { console.error(err); process.exit(1); });
