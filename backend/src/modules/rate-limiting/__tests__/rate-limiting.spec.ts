import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  INestApplication,
  Post,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  SkipThrottle,
  ThrottlerModule,
  ThrottlerStorageService,
} from '@nestjs/throttler';
import request from 'supertest';
import { configValidationSchema } from '../../../config/config.validation';
import { AuthController } from '../../auth/auth.controller';
import { HealthController } from '../../health/health.controller';
import { PaymentsController } from '../../payments/payments.controller';
import {
  RATE_LIMIT_POLICY_KEY,
  RateLimitPolicy,
} from '../decorators/rate-limit-policy.decorator';
import { AppThrottlerGuard } from '../guards/app-throttler.guard';
import { RedisThrottlerStorage } from '../storage/redis-throttler.storage';

@Controller('test-rate-limit')
class TestRateLimitController {
  @Get('public')
  publicEndpoint() {
    return { ok: true };
  }

  @RateLimitPolicy('auth_login')
  @Post('login')
  @HttpCode(HttpStatus.OK)
  loginEndpoint() {
    return { ok: true };
  }

  @RateLimitPolicy('payment_initiate')
  @Post('payment-initiate')
  @HttpCode(HttpStatus.OK)
  paymentInitiateEndpoint() {
    return { ok: true };
  }

  @SkipThrottle()
  @Get('health')
  healthEndpoint() {
    return { status: 'ok' };
  }
}

describe('Rate Limiting', () => {
  describe('Config validation schema', () => {
    const baseEnv = {
      MONGODB_URI: 'mongodb://localhost:27017/test',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      GOOGLE_CLIENT_ID: 'google-client-id',
    };

    it('applies safe defaults for all rate-limit variables', () => {
      const { error, value } = configValidationSchema.validate(baseEnv);
      expect(error).toBeUndefined();
      expect(value.THROTTLE_ENABLED).toBe(true);
      expect(value.TRUST_PROXY).toBe('false');
      expect(value.THROTTLE_GLOBAL_TTL_MS).toBe(60000);
      expect(value.THROTTLE_GLOBAL_LIMIT).toBe(120);
      expect(value.THROTTLE_AUTH_LOGIN_LIMIT).toBe(5);
      expect(value.THROTTLE_AUTH_REGISTER_LIMIT).toBe(5);
      expect(value.THROTTLE_AUTH_REFRESH_LIMIT).toBe(20);
      expect(value.THROTTLE_PAYMENT_INITIATE_LIMIT).toBe(10);
    });

    it('accepts valid redis:// / rediss:// URLs and rejects invalid THROTTLE_STORAGE or out-of-range limits', () => {
      const validRedis = configValidationSchema.validate({
        ...baseEnv,
        REDIS_URL: 'rediss://default:secret@redis.example.com:6379',
        THROTTLE_STORAGE: 'redis',
      });
      expect(validRedis.error).toBeUndefined();

      const invalidStorage = configValidationSchema.validate({
        ...baseEnv,
        THROTTLE_STORAGE: 'mongodb',
      });
      expect(invalidStorage.error).toBeDefined();

      const invalidLimit = configValidationSchema.validate({
        ...baseEnv,
        THROTTLE_GLOBAL_LIMIT: 0,
      });
      expect(invalidLimit.error).toBeDefined();
    });
  });

  describe('Controller policy metadata', () => {
    it('attaches expected RateLimitPolicy and SkipThrottle metadata on real controllers', () => {
      const reflector = new Reflector();
      expect(
        reflector.get(RATE_LIMIT_POLICY_KEY, AuthController.prototype.login),
      ).toBe('auth_login');
      expect(
        reflector.get(
          RATE_LIMIT_POLICY_KEY,
          AuthController.prototype.googleLogin,
        ),
      ).toBe('auth_login');
      expect(
        reflector.get(RATE_LIMIT_POLICY_KEY, AuthController.prototype.register),
      ).toBe('auth_register');
      expect(
        reflector.get(RATE_LIMIT_POLICY_KEY, AuthController.prototype.refresh),
      ).toBe('auth_refresh');
      expect(
        reflector.get(
          RATE_LIMIT_POLICY_KEY,
          PaymentsController.prototype.initiatePayment,
        ),
      ).toBe('payment_initiate');
      expect(
        reflector.get(
          'THROTTLER:SKIPdefault',
          HealthController.prototype.check,
        ),
      ).toBe(true);
    });
  });

  describe('AppThrottlerGuard tracker & 429 behavior', () => {
    it('tracks authenticated users by userId and unauthenticated requests by Express req.ip', async () => {
      const guard = new AppThrottlerGuard(
        { throttlers: [{ name: 'default', ttl: 60000, limit: 10 }] },
        new ThrottlerStorageService(),
        new Reflector(),
        new ConfigService(),
      );

      const getTracker = (
        guard as unknown as {
          getTracker: (req: Record<string, unknown>) => Promise<string>;
        }
      ).getTracker.bind(guard);

      await expect(
        getTracker({ user: { sub: 'user-123' }, ip: '10.0.0.1' }),
      ).resolves.toBe('user:user-123');

      // Ignores spoofed X-Forwarded-For when Express req.ip is 127.0.0.1
      await expect(
        getTracker({
          ip: '127.0.0.1',
          headers: { 'x-forwarded-for': '9.9.9.9' },
        }),
      ).resolves.toBe('ip:127.0.0.1');
    });
  });

  describe('RedisThrottlerStorage', () => {
    it('increments hits atomically via Lua eval and reports blocked state in seconds', async () => {
      const mockRedis = {
        eval: jest.fn().mockResolvedValue([6, 45_000, 1, 45_000]),
        quit: jest.fn().mockResolvedValue('OK'),
      };

      const storage = new RedisThrottlerStorage(mockRedis as never);
      const result = await storage.increment(
        'ip:1.2.3.4',
        60_000,
        5,
        0,
        'default',
      );

      expect(mockRedis.eval).toHaveBeenCalledTimes(1);
      expect(mockRedis.eval).toHaveBeenCalledWith(
        expect.any(String),
        2,
        'throttle:default:ip:1.2.3.4',
        'throttle:default:ip:1.2.3.4:blocked',
        '60000',
        '5',
        '0',
      );
      expect(result).toEqual({
        totalHits: 6,
        timeToExpire: 45,
        isBlocked: true,
        timeToBlockExpire: 45,
      });

      await storage.onModuleDestroy();
      expect(mockRedis.quit).toHaveBeenCalledTimes(1);
    });
  });

  describe('HTTP integration (supertest)', () => {
    let app: INestApplication;

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({
            isGlobal: true,
            ignoreEnvFile: true,
            load: [
              () => ({
                THROTTLE_ENABLED: true,
                THROTTLE_GLOBAL_TTL_MS: 60_000,
                THROTTLE_GLOBAL_LIMIT: 4,
                THROTTLE_AUTH_LOGIN_TTL_MS: 60_000,
                THROTTLE_AUTH_LOGIN_LIMIT: 2,
                THROTTLE_PAYMENT_INITIATE_TTL_MS: 60_000,
                THROTTLE_PAYMENT_INITIATE_LIMIT: 2,
              }),
            ],
          }),
          ThrottlerModule.forRoot({
            throttlers: [{ name: 'default', ttl: 60_000, limit: 4 }],
          }),
        ],
        controllers: [TestRateLimitController],
        providers: [
          {
            provide: APP_GUARD,
            useClass: AppThrottlerGuard,
          },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();
    });

    afterEach(async () => {
      await app.close();
    });

    it('allows legitimate requests within global limit and returns 429 when exceeded', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];

      for (let i = 0; i < 4; i++) {
        await request(server).get('/test-rate-limit/public').expect(200);
      }

      const blocked = await request(server)
        .get('/test-rate-limit/public')
        .expect(429);

      expect(blocked.headers['retry-after']).toBeDefined();
      expect(blocked.body).toMatchObject({
        statusCode: 429,
        error: 'Too Many Requests',
      });
      expect(typeof (blocked.body as { retryAfter: number }).retryAfter).toBe(
        'number',
      );
    });

    it('enforces stricter limit on auth login endpoints', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];

      await request(server).post('/test-rate-limit/login').expect(200);
      await request(server).post('/test-rate-limit/login').expect(200);
      await request(server).post('/test-rate-limit/login').expect(429);
    });

    it('enforces stricter limit on payment initiation endpoint', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];

      await request(server)
        .post('/test-rate-limit/payment-initiate')
        .expect(200);
      await request(server)
        .post('/test-rate-limit/payment-initiate')
        .expect(200);
      await request(server)
        .post('/test-rate-limit/payment-initiate')
        .expect(429);
    });

    it('skips rate limiting on @SkipThrottle() health endpoint', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];

      for (let i = 0; i < 8; i++) {
        await request(server).get('/test-rate-limit/health').expect(200);
      }
    });
  });
});
