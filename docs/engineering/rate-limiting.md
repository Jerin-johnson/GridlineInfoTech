# Backend API Rate Limiting

Production rate limiting is implemented in `backend/src/modules/rate-limiting/` using `@nestjs/throttler` with a global `AppThrottlerGuard`, environment-driven policies, and shared Redis storage (`ioredis`) for multi-instance deployments.

## Strategy & Protected Endpoints

`AppThrottlerGuard` runs globally via `APP_GUARD` immediately after `JwtAuthGuard`:
- **Tracker identity:** Authenticated requests are tracked by `user:<userId>` (so users behind shared NATs do not throttle one another); unauthenticated requests are tracked by `ip:<req.ip>`.
- **Default global limit:** `120` requests per `60s` (`THROTTLE_GLOBAL_LIMIT` / `THROTTLE_GLOBAL_TTL_MS`), allowing normal storefront browsing, checkout, and `4s` crypto payment polling.

| Policy / Endpoint | Default Limit | Default Window | Purpose |
| :--- | :--- | :--- | :--- |
| Global default (`*`) | `120` | `60s` | Scraping & flood protection |
| `POST /api/v1/auth/login` (`auth_login`) | `5` | `60s` | Brute-force login protection |
| `POST /api/v1/auth/google` (`auth_login`) | `5` | `60s` | OAuth abuse protection |
| `POST /api/v1/auth/register` (`auth_register`) | `5` | `300s` (5m) | Registration spam protection |
| `POST /api/v1/auth/refresh` (`auth_refresh`) | `20` | `60s` | Refresh-token abuse protection |
| `POST /api/v1/payments/initiate` (`payment_initiate`) | `10` | `60s` | Payment initiation flood protection |
| `GET /api/v1/health` (`@SkipThrottle()`) | Exempt | — | Uninterrupted health probes |

## Configuration & Environment Variables

All limits are validated at startup in `backend/src/config/config.validation.ts` and can be adjusted in `.env` without code changes:

- `REDIS_URL` (optional `redis://` or `rediss://` URL; required when `THROTTLE_STORAGE=redis`)
- `THROTTLE_ENABLED` (default `true`)
- `THROTTLE_STORAGE` (`redis` | `memory`; uses `RedisThrottlerStorage` when `REDIS_URL` is configured and `THROTTLE_STORAGE` is not `memory`, otherwise falls back to in-memory `ThrottlerStorageService`)
- `TRUST_PROXY` (default `false`; set to `1`, `true`, or `loopback` only when deployed behind a trusted reverse proxy)
- `THROTTLE_GLOBAL_TTL_MS` (default `60000`), `THROTTLE_GLOBAL_LIMIT` (default `120`)
- `THROTTLE_AUTH_LOGIN_TTL_MS` (default `60000`), `THROTTLE_AUTH_LOGIN_LIMIT` (default `5`)
- `THROTTLE_AUTH_REGISTER_TTL_MS` (default `300000`), `THROTTLE_AUTH_REGISTER_LIMIT` (default `5`)
- `THROTTLE_AUTH_REFRESH_TTL_MS` (default `60000`), `THROTTLE_AUTH_REFRESH_LIMIT` (default `20`)
- `THROTTLE_PAYMENT_INITIATE_TTL_MS` (default `60000`), `THROTTLE_PAYMENT_INITIATE_LIMIT` (default `10`)

## Production Storage & Proxy Considerations

- **Shared Redis storage (`RedisThrottlerStorage`):** Uses a single shared `ioredis` client (`REDIS_RATE_LIMIT_CLIENT`) with an atomic Lua script (`INCR` + `PEXPIRE` + optional block key) so counters and TTL windows are shared across horizontally scaled backend instances in a single round-trip, and closes cleanly on `OnModuleDestroy`.
- **Proxy / IP security:** `main.ts` configures Express `trust proxy` from `TRUST_PROXY`. `AppThrottlerGuard` reads `req.ip` rather than raw `X-Forwarded-For` headers so attackers cannot spoof forwarded headers to bypass rate limits when `TRUST_PROXY=false`.
- **429 Response:** Exceeded limits return HTTP `429 Too Many Requests` with `Retry-After` and `X-RateLimit-*` headers and `{ statusCode: 429, error: "Too Many Requests", message, retryAfter }`.
