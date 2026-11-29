# APEX ATELIER — Premium Automotive Accessories E-Commerce Platform

A full-stack, single-vendor automotive accessories e-commerce platform built with **Next.js 16**, **NestJS 11**, **TypeScript**, **MongoDB**, **Redis**, **GSAP + Three.js**, and **Ethereum Sepolia USDC** wallet checkout with server-side blockchain verification.

---

## 1. Architecture & Technology Stack

### Frontend (`client-web/`)
- **Framework:** Next.js 16 (App Router, Turbopack, SSR + ISR) & React 19
- **Language:** TypeScript
- **Styling:** Tailwind CSS 4 with an editorial obsidian/crimson design system
- **Motion & 3D:** GSAP + `@gsap/react` (`ScrollTrigger`, `prefers-reduced-motion` support), Three.js / React Three Fiber (`ForgedWheel3D` interactive 360° wheel inspector with dynamic fallback)
- **State & Data:** Zustand (`persist` for guest cart + login merge), TanStack Query, Axios with automatic refresh-token interceptor
- **Web3 Wallet:** Reown AppKit + Wagmi + Viem (Sepolia USDC)

### Backend (`backend/`)
- **Framework:** NestJS 11 (Modular Repository Pattern)
- **Database:** MongoDB + Mongoose 8 (atomic stock reservations, optional transactions, order/address snapshots)
- **Rate Limiting & Infrastructure:** Redis (`ioredis`) + `@nestjs/throttler` Lua-backed distributed rate limiting (`AppThrottlerGuard`), structured `ConsoleLogger` (`AppLoggerService` + `RequestLoggingMiddleware`)
- **Authentication:** HTTP-only JWT access/refresh cookies + Google OAuth (`google-auth-library`) + RBAC (`RolesGuard`)
- **Media:** Cloudinary image uploads
- **Blockchain Verification:** Direct JSON-RPC verification (`BlockchainVerifierService`) validating chain, token contract, recipient, amount, receipt status, and confirmation count

### Why MongoDB?
MongoDB fits an automotive parts catalog where technical specifications vary across categories (e.g., wheel offset/bolt pattern vs. exhaust diameter/material), while allowing atomic single-document order snapshots (`statusHistory`, `items`, `shippingAddress`) and conditional inventory updates without rigid schema migrations.

---

## 2. Project Structure

```text
GridLineInfoEcommerce/
├── backend/                     # NestJS REST API
│   ├── src/
│   │   ├── config/              # Joi-validated env configuration
│   │   ├── database/seeds/      # Catalog, brand, category & demo user seed
│   │   └── modules/             # auth, users, brands, categories, products,
│   │                            # cart, orders, payments, admin-dashboard,
│   │                            # rate-limiting, logger, redis, uploads, health
│   └── .env.example
├── client-web/                  # Next.js 16 storefront & admin console
│   ├── public/images/landing/   # Localized landing-page imagery
│   ├── src/
│   │   ├── app/                 # (storefront), (auth), (admin) route groups
│   │   ├── components/          # Landing, shop, cart, checkout, auth, admin UI
│   │   ├── hooks/               # Reusable hooks (checkout, crypto, admin, etc.)
│   │   ├── lib/api/             # Typed Axios/fetch API clients & interceptors
│   │   └── store/               # Zustand guest/authenticated cart store
│   └── .env.example
└── docs/                        # API, database, payments, Postman & scalability docs
    ├── api/
    ├── database/
    ├── engineering/
    ├── payments/
    ├── postman/
    └── scalability.md           # Deep-dive on architecture limits, BullMQ & WebSockets
```

---

## 3. Local Setup & Installation

### Prerequisites
- **Node.js** `20+`
- **MongoDB** (local instance or MongoDB Atlas)
- **Redis** (local instance or Upstash/Redis Cloud for distributed rate limiting)

### 3.1 Backend Setup (`backend/`)
```bash
cd backend
npm install
cp .env.example .env
```
Configure `backend/.env` with your MongoDB URI, Redis URL, JWT secrets, CORS origin (`http://localhost:3000`), and Sepolia RPC/treasury settings.

Seed the catalog, brands, categories, and demo accounts:
```bash
npm run seed:catalog
```

Start the backend API (`http://localhost:5000/api/v1`):
```bash
npm run dev
```

### 3.2 Frontend Setup (`client-web/`)
```bash
cd client-web
npm install
cp .env.example .env.local
```
Configure `client-web/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1`, optional `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_REOWN_PROJECT_ID`, and Sepolia settings).

Start the frontend (`http://localhost:3000`):
```bash
npm run dev
```

---

## 4. Demo Credentials (Seeded)

After running `npm run seed:catalog` in `backend/`, both **Customer Login (`/login`)** and **Admin Login (`/admin/login`)** also include a **"Load demo credentials"** button for quick testing:

| Role | Email | Password | Login Route |
|---|---|---|---|
| **Admin** | `admin@gridline.com` | `Admin@123456` | `/admin/login` |
| **Customer** | `customer@gridline.com` | `Customer@123456` | `/login` |

---

## 5. Crypto Wallet Payment & Verification Instructions

- **Network:** Ethereum **Sepolia Testnet** (`chainId: 11155111`)
- **Token:** Sepolia **USDC** (`ERC-20`)
- **Required Confirmations:** `3` (`CRYPTO_REQUIRED_CONFIRMATIONS=3`)
- **Payment Window:** `30` minutes (`CRYPTO_PAYMENT_WINDOW_MINUTES=30`)

### Testing Steps
1. Install **MetaMask** (or connect via WalletConnect) and switch to **Sepolia Testnet**.
2. Ensure your wallet has **SepoliaETH** (for gas) and **test USDC**.
3. Add an item to your bag, proceed to `/checkout`, fill shipping details, and select **Crypto Wallet (Sepolia USDC)**.
4. Connect your wallet (`Connect Wallet`), verify the authoritative server-computed USDC amount and treasury address, and click **Pay**.
5. Approve the ERC-20 transfer in MetaMask.
6. The frontend submits the resulting `txHash` to `POST /api/v1/payments/verify`. The backend independently verifies on-chain:
   - Transaction receipt succeeded (`status === 0x1`)
   - ERC-20 `Transfer` log matches the configured USDC contract, treasury destination, and exact expected amount
   - Confirmations (`currentBlock - receiptBlock + 1 >= 3`) before transitioning the order from `confirming` → `paid` / `payment_confirmed`.
7. View the timestamped order timeline in `/profile/orders/[orderId]` or `/admin/orders/[orderId]`.

For full payment state-machine details, see [docs/payments/](file:///d:/Downloads/GridLineInfoEcommerce/docs/payments/README.md).

---

## 6. Testing & Verification

### Backend (`37` suites, `326` tests)
```bash
cd backend
npm run lint
npm run build
npm test
```

### Frontend
```bash
cd client-web
npx tsc --noEmit
npm run lint
npm run build
```

---

## 7. API & Additional Documentation

- **Postman Collection & Guide:** [docs/postman/README.md](file:///d:/Downloads/GridLineInfoEcommerce/docs/postman/README.md) & [gridline-api.postman_collection.json](file:///d:/Downloads/GridLineInfoEcommerce/docs/postman/gridline-api.postman_collection.json)
- **Domain API Guides:** [Cart](file:///d:/Downloads/GridLineInfoEcommerce/docs/api/cart.md), [Orders](file:///d:/Downloads/GridLineInfoEcommerce/docs/api/orders.md), [Payments](file:///d:/Downloads/GridLineInfoEcommerce/docs/api/payments.md), [Catalog](file:///d:/Downloads/GridLineInfoEcommerce/docs/api/product-catalog.md), [Profile](file:///d:/Downloads/GridLineInfoEcommerce/docs/api/user-profile.md)
- **Database & ERD:** [docs/database/database.md](file:///d:/Downloads/GridLineInfoEcommerce/docs/database/database.md)
- **Rate Limiting:** [docs/engineering/rate-limiting.md](file:///d:/Downloads/GridLineInfoEcommerce/docs/engineering/rate-limiting.md)
- **Architecture Limitations & Scalability (Queues + WebSockets):** [docs/scalability.md](file:///d:/Downloads/GridLineInfoEcommerce/docs/scalability.md)

---

## 8. Deployment Notes

- **Frontend:** Deployed on **Vercel** (`client-web` root directory). Set `NEXT_PUBLIC_API_URL` to the live HTTPS backend URL.
- **Backend:** Deployed on **Render / Railway** (`backend` root directory). Ensure:
  - `NODE_ENV=production`
  - `CORS_ORIGINS` includes the deployed Vercel domain
  - `TRUST_PROXY=true` (or proxy hop count) for accurate client IP rate-limiting & logging behind reverse proxies
  - `COOKIE_SECURE=true` / `SameSite=None` when frontend and backend are on separate origins over HTTPS
  - `REDIS_URL`, `MONGODB_URI`, and `CRYPTO_RPC_URL` are configured securely in platform environment variables.

---

## 9. Key Architectural Decisions, Known Limitations & Next Improvements

- **Key Decisions:**
  - Server-authoritative pricing, inventory reservation, and RPC verification (browser `txHash` is never trusted alone).
  - Repository pattern across NestJS modules for clean testability and storage isolation.
  - Localized landing page editorial imagery (`client-web/public/images/landing/`) for zero external image latency.
  - Atomic MongoDB pipeline deduplication on `statusHistory` so repeated verification checks never bloat order timelines.
- **Known Limitations & Next Improvements:**
  - Crypto confirmation tracking currently relies on client-side polling during checkout; moving this to **BullMQ background workers + WebSockets/SSE** and adding multi-RPC failover + Redis catalog caching is detailed in [docs/scalability.md](file:///d:/Downloads/GridLineInfoEcommerce/docs/scalability.md).
