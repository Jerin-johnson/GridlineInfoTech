import {
  BadRequestException,
  Controller,
  Get,
  INestApplication,
  MiddlewareConsumer,
  Module,
  NestModule,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configValidationSchema } from '../../../config/config.validation';
import {
  AppLoggerService,
  resolveEnabledLogLevels,
  sanitizeLogMeta,
} from '../app-logger.service';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { APP_LOGGER, type IAppLogger } from '../interfaces/logger.interface';
import { LoggerModule } from '../logger.module';
import { RequestLoggingMiddleware } from '../middleware/request-logging.middleware';

@Controller('test-logging')
class TestLoggingController {
  @Get('ok')
  ok() {
    return { ok: true };
  }

  @Get('bad-request')
  badRequest() {
    throw new BadRequestException('Validation failed');
  }

  @Get('boom')
  boom() {
    throw new Error('mongodb://internal-secret:27017 connection lost');
  }
}

describe('Structured Application & Request Logging', () => {
  describe('Config validation & log levels', () => {
    const baseEnv = {
      MONGODB_URI: 'mongodb://localhost:27017/test',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      GOOGLE_CLIENT_ID: 'google-client-id',
    };

    it('accepts valid LOG_LEVEL, LOG_FORMAT, and LOG_HTTP_ENABLED values', () => {
      const { error, value } = configValidationSchema.validate({
        ...baseEnv,
        LOG_LEVEL: 'warn',
        LOG_FORMAT: 'json',
        LOG_HTTP_ENABLED: false,
      });
      expect(error).toBeUndefined();
      expect(value.LOG_LEVEL).toBe('warn');
      expect(value.LOG_FORMAT).toBe('json');
      expect(value.LOG_HTTP_ENABLED).toBe(false);
    });

    it('rejects invalid LOG_LEVEL or LOG_FORMAT', () => {
      const invalidLevel = configValidationSchema.validate({
        ...baseEnv,
        LOG_LEVEL: 'trace',
      });
      expect(invalidLevel.error).toBeDefined();

      const invalidFormat = configValidationSchema.validate({
        ...baseEnv,
        LOG_FORMAT: 'xml',
      });
      expect(invalidFormat.error).toBeDefined();
    });

    it('resolves hierarchical NestJS log levels', () => {
      expect(resolveEnabledLogLevels('error')).toEqual(['fatal', 'error']);
      expect(resolveEnabledLogLevels('log')).toEqual([
        'fatal',
        'error',
        'warn',
        'log',
      ]);
      expect(resolveEnabledLogLevels('debug')).toEqual([
        'fatal',
        'error',
        'warn',
        'log',
        'debug',
      ]);
    });

    it('redacts sensitive keys recursively in log metadata', () => {
      const sanitized = sanitizeLogMeta({
        userId: 'u1',
        password: 'Password123!',
        nested: {
          accessToken: 'jwt-secret',
          authorization: 'Bearer abc',
          safeField: 'ok',
        },
      });
      expect(sanitized).toEqual({
        userId: 'u1',
        password: '[REDACTED]',
        nested: {
          accessToken: '[REDACTED]',
          authorization: '[REDACTED]',
          safeField: 'ok',
        },
      });
    });

    it('configures AppLoggerService cleanly for production JSON vs development pretty mode', () => {
      const prodConfig = new ConfigService({
        NODE_ENV: 'production',
        LOG_LEVEL: 'log',
      });
      const prodLogger = new AppLoggerService(prodConfig);
      expect(prodLogger).toBeDefined();

      const devConfig = new ConfigService({
        NODE_ENV: 'development',
        LOG_LEVEL: 'debug',
      });
      const devLogger = new AppLoggerService(devConfig);
      expect(devLogger).toBeDefined();
    });
  });

  describe('HTTP RequestLoggingMiddleware & AllExceptionsFilter', () => {
    let app: INestApplication;
    const logEventMock = jest.fn();

    @Module({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              NODE_ENV: 'production',
              LOG_HTTP_ENABLED: true,
            }),
          ],
        }),
        LoggerModule,
      ],
      controllers: [TestLoggingController],
      providers: [
        {
          provide: APP_FILTER,
          useClass: AllExceptionsFilter,
        },
      ],
    })
    class TestAppModule implements NestModule {
      configure(consumer: MiddlewareConsumer) {
        consumer.apply(RequestLoggingMiddleware).forRoutes('*');
      }
    }

    beforeEach(async () => {
      jest.clearAllMocks();
      const mockLogger: IAppLogger = {
        log: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn(),
        verbose: jest.fn(),
        logEvent: logEventMock,
      };

      const moduleRef = await Test.createTestingModule({
        imports: [TestAppModule],
      })
        .overrideProvider(APP_LOGGER)
        .useValue(mockLogger)
        .compile();

      app = moduleRef.createNestApplication();
      await app.init();
    });

    afterEach(async () => {
      await app.close();
    });

    it('attaches X-Request-Id and logs successful HTTP request once with method, path, status, duration, and ip', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];
      const res = await request(server)
        .get('/test-logging/ok?token=ignoreme')
        .set('x-request-id', 'req-trace-42')
        .expect(200);

      expect(res.headers['x-request-id']).toBe('req-trace-42');
      expect(logEventMock).toHaveBeenCalledTimes(1);
      expect(logEventMock).toHaveBeenCalledWith(
        'log',
        'http.request',
        expect.objectContaining({
          requestId: 'req-trace-42',
          method: 'GET',
          path: '/test-logging/ok',
          statusCode: 200,
          durationMs: expect.any(Number) as number,
          ip: expect.any(String) as string,
        }),
        'HTTP',
      );
    });

    it('logs 4xx HttpException only once via RequestLoggingMiddleware without duplicate filter log', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];
      const res = await request(server)
        .get('/test-logging/bad-request')
        .expect(400);

      expect(res.headers['x-request-id']).toBeDefined();
      expect(logEventMock).toHaveBeenCalledTimes(1);
      expect(logEventMock).toHaveBeenCalledWith(
        'warn',
        'http.request',
        expect.objectContaining({
          statusCode: 400,
          path: '/test-logging/bad-request',
        }),
        'HTTP',
      );
    });

    it('logs unexpected 500 error in AllExceptionsFilter without leaking internal error details or stack in production', async () => {
      const server = app.getHttpServer() as Parameters<typeof request>[0];
      const res = await request(server).get('/test-logging/boom').expect(500);

      expect(res.body).toEqual({
        statusCode: 500,
        message: 'Internal server error',
        requestId: res.headers['x-request-id'],
      });
      expect(JSON.stringify(res.body)).not.toContain('internal-secret');

      expect(logEventMock).toHaveBeenCalledWith(
        'error',
        'http.unhandled_exception',
        expect.objectContaining({
          requestId: res.headers['x-request-id'],
          statusCode: 500,
          errorName: 'Error',
        }),
        'ExceptionsFilter',
      );
      expect(logEventMock).toHaveBeenCalledWith(
        'error',
        'http.request',
        expect.objectContaining({
          statusCode: 500,
        }),
        'HTTP',
      );
    });
  });
});
