import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { APP_LOGGER, type IAppLogger } from '../interfaces/logger.interface';
import type { RequestWithContext } from '../middleware/request-logging.middleware';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    @Inject(APP_LOGGER)
    private readonly logger: IAppLogger,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithContext>();
    const requestId = request?.requestId;
    const path = (request?.originalUrl || request?.url || '/').split('?')[0];

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (status >= 500) {
        this.logger.logEvent(
          'error',
          'http.exception',
          {
            requestId,
            method: request?.method,
            path,
            statusCode: status,
            errorName: exception.name,
            errorMessage: exception.message,
          },
          'ExceptionsFilter',
        );
      }

      response.status(status).json(exceptionResponse);
      return;
    }

    const isProduction =
      this.configService?.get<string>('NODE_ENV') === 'production';
    const err = exception instanceof Error ? exception : undefined;

    this.logger.logEvent(
      'error',
      'http.unhandled_exception',
      {
        requestId,
        method: request?.method,
        path,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        errorName: err?.name ?? 'UnknownError',
        errorMessage: err?.message ?? 'Unexpected error',
        ...(!isProduction && err?.stack ? { stack: err.stack } : {}),
      },
      'ExceptionsFilter',
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      ...(requestId ? { requestId } : {}),
    });
  }
}
