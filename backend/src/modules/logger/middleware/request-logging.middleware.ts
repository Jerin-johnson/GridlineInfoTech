import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NestMiddleware, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import type { JwtPayload } from '../../auth/interfaces/auth.interfaces';
import { APP_LOGGER, type IAppLogger } from '../interfaces/logger.interface';

export interface RequestWithContext extends Request {
  requestId?: string;
  user?: JwtPayload;
}

const REQUEST_ID_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly httpLoggingEnabled: boolean;

  constructor(
    @Inject(APP_LOGGER)
    private readonly logger: IAppLogger,
    @Optional()
    private readonly configService?: ConfigService,
  ) {
    this.httpLoggingEnabled =
      this.configService?.get<boolean>('LOG_HTTP_ENABLED') ?? true;
  }

  use(req: RequestWithContext, res: Response, next: NextFunction): void {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && REQUEST_ID_REGEX.test(incomingId)
        ? incomingId
        : randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    if (!this.httpLoggingEnabled) {
      next();
      return;
    }

    const startedAt = Date.now();

    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      const statusCode = res.statusCode;
      const level =
        statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'log';
      const path = (req.originalUrl || req.url || '/').split('?')[0];
      const ip = req.ip || req.socket?.remoteAddress || 'unknown';

      this.logger.logEvent(
        level,
        'http.request',
        {
          requestId,
          method: req.method,
          path,
          statusCode,
          durationMs,
          ip,
          ...(req.user?.sub ? { userId: req.user.sub } : {}),
        },
        'HTTP',
      );
    });

    next();
  }
}
