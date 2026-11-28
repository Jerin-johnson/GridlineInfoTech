export const APP_LOGGER = 'APP_LOGGER';

export type AppLogLevel =
  'fatal' | 'error' | 'warn' | 'log' | 'debug' | 'verbose';

export interface IAppLogger {
  log(message: unknown, context?: string): void;
  error(message: unknown, stackOrContext?: string, context?: string): void;
  warn(message: unknown, context?: string): void;
  debug(message: unknown, context?: string): void;
  verbose(message: unknown, context?: string): void;
  logEvent(
    level: 'log' | 'warn' | 'error' | 'debug',
    event: string,
    meta?: Record<string, unknown>,
    context?: string,
  ): void;
}
