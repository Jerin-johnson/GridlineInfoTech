import { Global, Module } from '@nestjs/common';
import { AppLoggerService } from './app-logger.service';
import { APP_LOGGER } from './interfaces/logger.interface';

@Global()
@Module({
  providers: [
    AppLoggerService,
    {
      provide: APP_LOGGER,
      useExisting: AppLoggerService,
    },
  ],
  exports: [AppLoggerService, APP_LOGGER],
})
export class LoggerModule {}
