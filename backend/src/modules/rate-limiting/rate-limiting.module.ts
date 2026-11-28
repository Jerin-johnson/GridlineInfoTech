import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerStorageService } from '@nestjs/throttler';
import Redis from 'ioredis';
import { AppThrottlerGuard } from './guards/app-throttler.guard';
import {
  REDIS_RATE_LIMIT_CLIENT,
  RedisThrottlerStorage,
} from './storage/redis-throttler.storage';

@Module({
  providers: [
    {
      provide: REDIS_RATE_LIMIT_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Redis | null => {
        const configuredStorage = configService.get<'memory' | 'redis'>(
          'THROTTLE_STORAGE',
        );
        const redisUrl = configService.get<string>('REDIS_URL')?.trim();

        if (configuredStorage === 'memory') {
          return null;
        }

        if (configuredStorage === 'redis' && !redisUrl) {
          throw new Error(
            'REDIS_URL must be configured when THROTTLE_STORAGE is set to "redis"',
          );
        }

        if (!redisUrl) {
          return null;
        }

        return new Redis(redisUrl, {
          maxRetriesPerRequest: 2,
          enableReadyCheck: true,
        });
      },
    },
    RedisThrottlerStorage,
  ],
  exports: [REDIS_RATE_LIMIT_CLIENT, RedisThrottlerStorage],
})
class RateLimitingStorageModule {}

@Module({
  imports: [
    RateLimitingStorageModule,
    ThrottlerModule.forRootAsync({
      imports: [RateLimitingStorageModule],
      inject: [ConfigService, REDIS_RATE_LIMIT_CLIENT, RedisThrottlerStorage],
      useFactory: (
        configService: ConfigService,
        redisClient: Redis | null,
        redisStorage: RedisThrottlerStorage,
      ) => {
        const enabled = configService.get<boolean>('THROTTLE_ENABLED') ?? true;

        return {
          throttlers: [
            {
              name: 'default',
              ttl:
                configService.get<number>('THROTTLE_GLOBAL_TTL_MS') ?? 60_000,
              limit: configService.get<number>('THROTTLE_GLOBAL_LIMIT') ?? 120,
            },
          ],
          skipIf: () => !enabled,
          storage: redisClient ? redisStorage : new ThrottlerStorageService(),
        };
      },
    }),
  ],
  providers: [AppThrottlerGuard],
  exports: [ThrottlerModule, AppThrottlerGuard, RateLimitingStorageModule],
})
export class RateLimitingModule {}
