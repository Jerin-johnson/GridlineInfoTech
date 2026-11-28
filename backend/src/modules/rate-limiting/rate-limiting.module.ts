import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule, ThrottlerStorageService } from '@nestjs/throttler';
import { AppThrottlerGuard } from './guards/app-throttler.guard';
import { RateLimit, RateLimitSchema } from './schemas/rate-limit.schema';
import { MongoThrottlerStorage } from './storage/mongo-throttler.storage';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: RateLimit.name, schema: RateLimitSchema },
    ]),
  ],
  providers: [MongoThrottlerStorage],
  exports: [MongoThrottlerStorage],
})
class RateLimitingStorageModule {}

@Module({
  imports: [
    RateLimitingStorageModule,
    ThrottlerModule.forRootAsync({
      imports: [RateLimitingStorageModule],
      inject: [ConfigService, MongoThrottlerStorage],
      useFactory: (
        configService: ConfigService,
        mongoStorage: MongoThrottlerStorage,
      ) => {
        const enabled = configService.get<boolean>('THROTTLE_ENABLED') ?? true;
        const nodeEnv = configService.get<string>('NODE_ENV') ?? 'development';
        const configuredStorage = configService.get<'memory' | 'mongodb'>(
          'THROTTLE_STORAGE',
        );
        const useMongo =
          configuredStorage === 'mongodb' ||
          (!configuredStorage && nodeEnv === 'production');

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
          storage: useMongo ? mongoStorage : new ThrottlerStorageService(),
        };
      },
    }),
  ],
  providers: [AppThrottlerGuard],
  exports: [ThrottlerModule, AppThrottlerGuard, RateLimitingStorageModule],
})
export class RateLimitingModule {}
