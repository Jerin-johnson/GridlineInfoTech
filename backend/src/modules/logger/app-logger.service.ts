import {
  ConsoleLogger,
  Injectable,
  LogLevel,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IAppLogger } from './interfaces/logger.interface';

const LOG_LEVEL_HIERARCHY: LogLevel[] = [
  'fatal',
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
];

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'accesstoken',
  'refreshtoken',
  'token',
  'tokenhash',
  'authorization',
  'cookie',
  'cookies',
  'secret',
  'privatekey',
  'seedphrase',
  'credential',
]);

export function resolveEnabledLogLevels(level: string): LogLevel[] {
  const index = LOG_LEVEL_HIERARCHY.indexOf(level as LogLevel);
  if (index === -1) {
    return ['fatal', 'error', 'warn', 'log'];
  }
  return LOG_LEVEL_HIERARCHY.slice(0, index + 1);
}

export function sanitizeLogMeta(
  meta?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeLogMeta(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

@Injectable()
export class AppLoggerService
  extends ConsoleLogger
  implements IAppLogger, OnModuleDestroy
{
  private readonly isJsonFormat: boolean;

  constructor(@Optional() private readonly configService?: ConfigService) {
    const nodeEnv = configService?.get<string>('NODE_ENV') ?? 'development';
    const configuredLevel = configService?.get<string>('LOG_LEVEL');
    const defaultLevel =
      nodeEnv === 'production' ? 'log' : nodeEnv === 'test' ? 'error' : 'debug';
    const effectiveLevel = configuredLevel ?? defaultLevel;

    const configuredFormat = configService?.get<string>('LOG_FORMAT');
    const useJson =
      configuredFormat === 'json' ||
      (!configuredFormat && nodeEnv === 'production');

    super('ApexAtelier', {
      logLevels: resolveEnabledLogLevels(effectiveLevel),
      json: useJson,
      colors: !useJson && nodeEnv !== 'test',
      timestamp: !useJson,
    });

    this.isJsonFormat = useJson;
  }

  logEvent(
    level: 'log' | 'warn' | 'error' | 'debug',
    event: string,
    meta?: Record<string, unknown>,
    context = 'App',
  ): void {
    const safeMeta = sanitizeLogMeta(meta);
    const payload = this.isJsonFormat
      ? { event, ...safeMeta }
      : safeMeta && Object.keys(safeMeta).length > 0
        ? `${event} ${JSON.stringify(safeMeta)}`
        : event;

    switch (level) {
      case 'error':
        this.error(payload, undefined, context);
        break;
      case 'warn':
        this.warn(payload, context);
        break;
      case 'debug':
        this.debug(payload, context);
        break;
      default:
        this.log(payload, context);
    }
  }

  onModuleDestroy(): void {
    this.logEvent('log', 'application.shutdown', undefined, 'Lifecycle');
  }
}
