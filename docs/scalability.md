# Architecture Limitations, Scalability & Real-Time Evolution

This document analyzes the current architecture of **APEX ATELIER**, identifies concrete scalability bottlenecks under production load, and lays out a production-ready roadmap for replacing client-side polling with **Redis-backed job queues (BullMQ)** and **real-time push transport (WebSockets / SSE)**.

---

## 1. Current Architecture Overview

Today, the platform runs as a clean, modular two-tier TypeScript system:

- **Frontend (`client-web/`):** Next.js 16 App Router (SSR + ISR + Client Components), Zustand (`persist` for guest cart), TanStack Query, GSAP + Three.js, Reown AppKit + Wagmi + Viem.
- **Backend (`backend/`):** NestJS 11 REST API using the Repository Pattern, MongoDB (Mongoose 8), Redis (`ioredis`) for distributed rate limiting (`@nestjs/throttler`), Cloudinary for media, and direct JSON-RPC calls (`eth_getTransactionReceipt`, `eth_blockNumber`) to Ethereum Sepolia.

```mermaid
flowchart LR
  User["Browser (Next.js + Wagmi)"] -->|"1. Send USDC tx"| Sepolia["Ethereum Sepolia RPC"]
  User -->|"2. Poll POST /payments/verify every ~4s"| API["NestJS API"]
  API -->|"Rate limit check (Lua)"| Redis["Redis (ioredis)"]
  API -->|"RPC receipt + blockNumber"| Sepolia
  API -->|"Read / Write Order & Payment"| Mongo["MongoDB"]
```

This architecture is intentionally pragmatic, easy to deploy (Vercel + Render/Railway), and verified across 37 backend test suites. However, as traffic grows, several structural bottlenecks emerge.

---

## 2. Current Architectural Limitations

### 2.1 The Polling Bottleneck (Crypto Confirmation & Order Status)
Currently, after a customer submits a Sepolia USDC transaction in MetaMask, the browser drives confirmation tracking by **repeatedly polling** `POST /api/v1/payments/verify` until `confirmations >= CRYPTO_REQUIRED_CONFIRMATIONS` (default `3`, ~36 seconds on Sepolia).

**Why client-side polling does not scale:**
1. **Wasted HTTP & Rate-Limit Pressure:** Each confirming checkout fires 6–10+ `POST /payments/verify` requests. With 500 concurrent checkouts, that is ~1,000+ verification requests/minute hitting a strict rate-limited endpoint, risking `429 Too Many Requests` for legitimate users.
2. **Redundant External RPC Calls:** Every poll triggers `eth_getTransactionReceipt` + `eth_blockNumber` against the Ethereum JSON-RPC provider (Alchemy/Infura/QuickNode). Under high concurrency, this exhausts RPC compute units/rate limits and adds 150–400ms tail latency per request.
3. **Tab-Close / Network-Drop Fragility:** If a customer closes their browser tab or loses mobile connectivity at `1/3` confirmations, polling stops. The order remains in `confirming` until the customer returns and triggers manual reconciliation (`POST /payments/reconcile`).
4. **Synchronous Request Thread Coupling:** HTTP request workers stay occupied waiting on external blockchain RPC I/O instead of serving fast catalog/cart traffic.
5. **Unnecessary Database Writes:** Without careful deduplication (which we mitigated in `mongo-order.repository.ts`), repeated polls trigger redundant database writes and audit checks.

### 2.2 Lazy Reservation Expiration
Crypto checkout reserves inventory for a configured window (`CRYPTO_PAYMENT_WINDOW_MINUTES`, default 30 minutes). Currently, expired pending orders rely on lazy checks or manual/scheduled reconciliation rather than deterministic per-order expiration timers. During flash drops of limited-stock automotive hardware, stale reservations can temporarily lock inventory.

### 2.3 Direct Database Reads on Public Catalog Endpoints
`GET /products`, `GET /brands`, and `GET /categories` query MongoDB on cache miss (mitigated partially by Next.js 60s ISR on the landing page, but `/shop` search/filter queries still hit MongoDB directly).

### 2.4 Single-Provider JSON-RPC Dependency
`BlockchainVerifierService` relies on a single configured `CRYPTO_RPC_URL`. If that RPC node experiences downtime or throttling, all crypto payment verifications stall.

---

## 3. Target Event-Driven Architecture: Queues + WebSockets

To eliminate polling and decouple blockchain I/O from HTTP request threads, we should move confirmation tracking and reservation timeouts to **BullMQ (backed by our existing Redis instance)** and push live state transitions over **WebSockets (or SSE)**.

```mermaid
flowchart TB
  Browser["Browser (Next.js)"]
  WS["NestJS WebSocket Gateway (@socket.io/redis-adapter)"]
  API["NestJS REST API"]
  Redis["Redis (Rate Limit + BullMQ + Pub/Sub)"]
  Worker["BullMQ Worker Process"]
  RPC["Multi-Provider Ethereum RPC"]
  Mongo["MongoDB"]

  Browser -->|"1. POST /payments/verify (once with txHash)"| API
  API -->|"2. Enqueue job (txHash, orderId)"| Redis
  API -->|"3. Return 202 Accepted (confirming)"| Browser
  Browser <-->|"4. Subscribe room order:{orderId}"| WS

  Worker -->|"5. Pull delayed job (~12s block cadence)"| Redis
  Worker -->|"6. Verify receipt & confirmations"| RPC
  Worker -->|"7. Atomic state update"| Mongo
  Worker -->|"8. Publish payment.confirming / payment.paid"| Redis
  Redis -->|"9. Fan-out across API instances"| WS
  WS -->|"10. Instant UI update (1/3 -> 2/3 -> Paid)"| Browser
```

---

## 4. Where to Introduce Queues (BullMQ on Existing Redis)

Because the backend already runs `ioredis` for rate limiting (`RedisModule`), **BullMQ** can share the same Redis infrastructure (using dedicated key prefixes/queues) with zero new infrastructure dependencies.

### 4.1 `crypto-verification` Queue (Replaces Frontend Polling)
- **Trigger:** When `POST /api/v1/payments/verify` receives a `txHash` for the first time, it validates ownership/window, persists the `confirming` attempt, enqueues a BullMQ job with `jobId: verify:${txHash}` (automatic deduplication!), and returns immediately.
- **Block-Aware Scheduling:**
  - If `pending_mempool` → re-enqueue with `delay: 6000` ms.
  - If `confirmations < requiredConfirmations` → calculate remaining blocks (`needed = required - current`) and schedule next check at `delay: Math.max(4000, needed * 10000)` ms instead of hammering RPC every 3 seconds.
  - If `confirmations >= requiredConfirmations` → atomically mark order `paid` + `payment_confirmed`, emit live event, and complete job.
- **Resilience:** Configure `attempts: 15`, exponential backoff on transient RPC `429`/`503` errors, and a Dead-Letter Queue (DLQ) for admin alerting if verification fails past max attempts.
- **Tab-Close Safety:** Even if the user closes their browser immediately after signing in MetaMask, the background worker still completes verification and marks the order `paid`.

### 4.2 `reservation-expiry` Delayed Queue (Deterministic Stock Release)
- **Trigger:** On `POST /api/v1/orders` (crypto checkout), enqueue a delayed job `expire-order:${orderId}` with `delay: CRYPTO_PAYMENT_WINDOW_MINUTES * 60 * 1000`.
- **Execution:** When the timer fires, the worker checks if the order is still `paymentStatus: 'pending'` (and not currently confirming a valid mined tx); if expired, it atomically transitions the order to `cancelled` / `expired` and restores reserved stock (`InventoryMovement`).
- **Cancellation:** If payment succeeds before the window expires, the verification worker removes/no-ops the pending expiry job.

### 4.3 `notifications` & `analytics` Queue (Non-Blocking Side Effects)
- Offload transactional emails (order confirmation, shipping updates), webhook dispatches, and admin dashboard cache warmups out of the critical checkout request path.

---

## 5. Replacing Polling with Live Push: WebSockets vs. SSE

### Option A: NestJS WebSockets (`@nestjs/websockets` + Socket.IO + `@socket.io/redis-adapter`) — Recommended for Full Platform
Best when you want **one real-time channel** serving both:
1. **Checkout & Order Tracking:** Customer joins authenticated room `order:${orderId}` and receives instant `payment:progress` (`1/3`, `2/3`) and `payment:confirmed` (`3/3`) events.
2. **Admin Live Operations Console:** Admins join `admin:orders` to see new orders, live crypto confirmations, and low-stock alerts appear in `/admin` without refreshing.

**Multi-Instance Scaling Requirement:**
In horizontally scaled deployments (multiple NestJS pods/containers), the browser's WebSocket connection might live on Instance A while the BullMQ worker publishes from Instance B. Using `@socket.io/redis-adapter` solves this cleanly via Redis Pub/Sub:
- Every NestJS instance subscribes to Redis channels.
- Worker emits `io.to(\`order:${orderId}\`).emit('payment:status', payload)` via `@socket.io/redis-emitter`.
- Redis fans out the event to whichever instance holds the customer's active socket.

### Option B: Server-Sent Events (`@Sse()` in NestJS) — Lightweight Alternative
If real-time updates are strictly server → client (e.g., only checkout confirmation progress):
- Built natively into NestJS (`@Sse('payments/:orderId/stream')` returning an RxJS `Observable`) over standard HTTP/2.
- Requires zero extra client library (`EventSource` is built into all browsers) and works seamlessly behind HTTP proxies/CDNs.
- Still uses Redis Pub/Sub under the hood when scaled across multiple backend instances.

### Summary Comparison

| Dimension | Current (HTTP Polling) | SSE (`@Sse`) | WebSockets (`Socket.IO` + Redis Adapter) |
|---|---|---|---|
| **HTTP requests per checkout** | 6–12+ `POST` calls | 1 long-lived stream | 1 persistent connection |
| **RPC calls per checkout** | 12–24+ (uncoordinated) | Driven by 1 BullMQ worker | Driven by 1 BullMQ worker |
| **Works if user closes tab?** | No (stops polling) | Worker still finishes | Worker still finishes |
| **Admin live dashboard updates** | Manual refresh | Possible (unidirectional) | Native (rooms + bidirectional) |
| **Horizontal scaling** | Stateless | Needs Redis Pub/Sub | Needs `@socket.io/redis-adapter` |

---

## 6. Additional Production Scalability Measures

1. **Multi-RPC Failover & Circuit Breaker:**
   - Configure primary + fallback Sepolia/Mainnet RPC URLs in `BlockchainVerifierService` with a circuit breaker so transient Alchemy/Infura outages automatically fail over.
2. **Redis Cache-Aside for Catalog Reads:**
   - Cache hot `/products`, `/brands`, and `/categories` payloads in Redis (`TTL: 60–300s`) and invalidate keys on admin product/brand/category mutations.
3. **MongoDB Indexing & Read Replicas:**
   - Ensure compound indexes on `(status, isFeatured, createdAt)`, `(category, price)`, `(user, createdAt)`, and `(order, verificationStatus)`.
   - Route heavy admin reporting aggregations (`AdminDashboardService`) to secondary read replicas (`readPreference=secondaryPreferred`) when running a replica set.
4. **Edge & Media Optimization:**
   - Landing page editorial assets are already localized in `client-web/public/images/landing/` to eliminate external CDN cold fetches; product images use Cloudinary with responsive sizing.
