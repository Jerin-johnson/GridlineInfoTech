import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
  type ThrottlerRequest,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';
import type { JwtPayload } from '../../auth/interfaces/auth.interfaces';
import {
  RATE_LIMIT_POLICY_KEY,
  type RateLimitPolicyName,
} from '../decorators/rate-limit-policy.decorator';

interface AuthenticatedExpressRequest extends Request {
  user?: JwtPayload;
}

const POLICY_ENV_MAP: Record<
  RateLimitPolicyName,
  { limitKey: string; ttlKey: string; defaultLimit: number; defaultTtl: number }
> = {
  auth_login: {
    limitKey: 'THROTTLE_AUTH_LOGIN_LIMIT',
    ttlKey: 'THROTTLE_AUTH_LOGIN_TTL_MS',
    defaultLimit: 5,
    defaultTtl: 60_000,
  },
  auth_register: {
    limitKey: 'THROTTLE_AUTH_REGISTER_LIMIT',
    ttlKey: 'THROTTLE_AUTH_REGISTER_TTL_MS',
    defaultLimit: 5,
    defaultTtl: 300_000,
  },
  auth_refresh: {
    limitKey: 'THROTTLE_AUTH_REFRESH_LIMIT',
    ttlKey: 'THROTTLE_AUTH_REFRESH_TTL_MS',
    defaultLimit: 20,
    defaultTtl: 60_000,
  },
  payment_initiate: {
    limitKey: 'THROTTLE_PAYMENT_INITIATE_LIMIT',
    ttlKey: 'THROTTLE_PAYMENT_INITIATE_TTL_MS',
    defaultLimit: 10,
    defaultTtl: 60_000,
  },
};

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions()
    options: ThrottlerModuleOptions,
    @InjectThrottlerStorage()
    storageService: ThrottlerStorage,
    @Inject(Reflector)
    reflector: Reflector,
    private readonly configService: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(
    req: AuthenticatedExpressRequest,
  ): Promise<string> {
    if (req.user?.sub) {
      return Promise.resolve(`user:${req.user.sub}`);
    }

    // Rely on Express req.ip (respects configured `trust proxy`) rather than raw X-Forwarded-For
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    return Promise.resolve(`ip:${clientIp}`);
  }

  protected async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<
      RateLimitPolicyName | undefined
    >(RATE_LIMIT_POLICY_KEY, [
      requestProps.context.getHandler(),
      requestProps.context.getClass(),
    ]);

    if (!policy) {
      return super.handleRequest(requestProps);
    }

    const mapping = POLICY_ENV_MAP[policy];
    const limit =
      this.configService.get<number>(mapping.limitKey) ?? mapping.defaultLimit;
    const ttl =
      this.configService.get<number>(mapping.ttlKey) ?? mapping.defaultTtl;

    return super.handleRequest({
      ...requestProps,
      limit,
      ttl,
    });
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const retryAfter = Math.max(
      1,
      throttlerLimitDetail.timeToBlockExpire ||
        throttlerLimitDetail.timeToExpire ||
        1,
    );

    return Promise.reject(
      new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: `Too many requests. Please try again in ${retryAfter} seconds.`,
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );
  }
}
