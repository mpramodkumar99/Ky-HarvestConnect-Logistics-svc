# logistics-svc Implementation Guide

## Overview
Manages shipment creation, delivery partner assignment, status tracking, and order callbacks for HarvestConnect. Runs on **port 3006**.

---

## Stack
| Item | Version |
|------|---------|
| Fastify | ^5.8.5 |
| Zod | ^4.4.3 |
| TypeScript | ^6.0.3 |

---

## Architecture

```
routes.ts  →  service.ts  →  repository.ts (InMemoryShipmentRepository)
                          →  ports.ts (DeliveryPartnerPort | OrderCallbackPort)
```

---

## Key Design Decisions

### Tracking ID Format
`HC${year}${counter.padStart(6, '0')}` e.g. `HC2026000001`. Counter starts at `2` in dev (seed uses `HC2026000001`). In production, the counter must be persisted (DB sequence or Redis INCR).

### Append-Only Timeline
`Shipment.timeline` is an array of `TimelineEvent` (`{ status, timestamp, location?, note? }`). Every status update appends a new event — history is never overwritten.

### Transition Validation
`isValidTransition(from, to)` in `service.ts`:
- Normal path must advance exactly one step in the ordered sequence
- `failed` is allowed from any non-delivered state

Status sequence: `assigned → picked_up → in_transit → out_for_delivery → delivered`

### Order Callbacks on Terminal States
- `delivered` → `orderPort.notifyDelivered(orderId)` — PATCH `/v1/orders/:id/status` `{ status: 'delivered' }`
- `failed` → `orderPort.notifyFailed(orderId, reason)` — POST `/v1/orders/:id/cancel`

Both callbacks are fire-and-forget (`.catch(() => {})`).

### Tracking Sync on Shipment Creation
`createShipment` immediately calls `orderPort.setTrackingInfo(orderId, trackingId, partnerId)` — POST `/v1/orders/:id/tracking` — so order-svc always knows the tracking ID.

---

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/shipments` | Create shipment + assign delivery partner |
| GET | `/v1/shipments/:id` | Get shipment by ID |
| GET | `/v1/shipments?orderId=&trackingId=&sellerId=` | Query shipments |
| PATCH | `/v1/shipments/:id/status` | Advance shipment status |

---

## Seed Data

| ID | OrderId | TrackingId | Status | Events |
|----|---------|------------|--------|--------|
| `ship-001` | `order-002` | `HC2026000001` | `in_transit` | assigned, picked_up, in_transit |

Seller: `seller-103` (Pochampally Weavers).

---

## Environment Variables

| Var | Default | Effect |
|-----|---------|--------|
| `ORDER_SVC_URL` | _(unset)_ | When set, switches to `HttpOrderCallback` |
| `PORT` | `3006` | Listening port |

---

## Files & Responsibilities

| File | Responsibility |
|------|----------------|
| `src/types.ts` | `ShipmentStatus`, `TimelineEvent`, `Shipment` |
| `src/schemas.ts` | Zod schemas: createShipment, updateStatus |
| `src/errors.ts` | `AppError` hierarchy |
| `src/ports.ts` | `DeliveryPartnerPort`, `OrderCallbackPort` + Fake/Http impls |
| `src/repository.ts` | `InMemoryShipmentRepository` with seed + tracking counter |
| `src/service.ts` | `LogisticsService` — createShipment, updateStatus, callbacks |
| `src/routes.ts` | Route registration + `handleError` |
| `src/server.ts` | Dependency wiring, port 3006 |

---

## Changes Required When Real Services Are Available

### DB Available
| File | Change |
|------|--------|
| `src/repository.ts` | Swap `InMemoryShipmentRepository` for Postgres; replace `counter` with a DB sequence |
| `src/server.ts` | Inject real repository |

### Real Delivery Partner (Delhivery / Shiprocket)
| File | Change |
|------|--------|
| `src/ports.ts` | Add `DelhiveryDeliveryProvider` implementing `DeliveryPartnerPort` (create shipment, get ETA) |
| `src/server.ts` | Wire `DELHIVERY_TOKEN` env var → real provider |

### Order-svc Available
| File | Change |
|------|--------|
| `src/server.ts` | Set `ORDER_SVC_URL` env var — automatically switches to `HttpOrderCallback` |
