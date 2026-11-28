import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AppLoggerService } from './modules/logger/app-logger.service';

function parseTrustProxy(raw: string | undefined): boolean | number | string {
  const normalized = (raw ?? 'false').trim().toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === '') {
    return false;
  }
  if (normalized === 'true') {
    return true;
  }
  const numeric = Number(normalized);
  if (Number.isInteger(numeric) && numeric > 0) {
    return numeric;
  }
  return raw!.trim();
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const appLogger = app.get(AppLoggerService);
  app.useLogger(appLogger);
  app.enableShutdownHooks();

  const configService = app.get(ConfigService);

  const expressApp = app.getHttpAdapter().getInstance() as {
    set: (key: string, value: unknown) => void;
  };
  expressApp.set(
    'trust proxy',
    parseTrustProxy(configService.get<string>('TRUST_PROXY')),
  );

  app.use(cookieParser());

  app.enableCors({
    origin: [
      'http://localhost:3000',
      'https://gridline-info-tech-ecommerce.vercel.app',
    ],
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  appLogger.logEvent(
    'log',
    'application.started',
    {
      port: Number(port),
      env: configService.get<string>('NODE_ENV') ?? 'development',
      logLevel: configService.get<string>('LOG_LEVEL') ?? 'default',
      logFormat: configService.get<string>('LOG_FORMAT') ?? 'auto',
    },
    'Bootstrap',
  );
}
void bootstrap();
