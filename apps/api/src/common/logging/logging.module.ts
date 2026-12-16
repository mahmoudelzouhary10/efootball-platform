import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Global, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import type { DestinationStream, LoggerOptions } from 'pino';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { scrub, scrubString } from './redact';

/** Where log lines go. Production and development: stdout. Tests: an in-memory sink. */
export const LOG_DESTINATION = Symbol('LOG_DESTINATION');

const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

/** Trust an incoming X-Request-Id only when it looks like an ID; otherwise make one. */
function requestId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
}

export function loggerOptions(cfg: AppConfig): LoggerOptions {
  return {
    level: cfg.LOG_LEVEL,
    base: { service: 'api' },
    // Header redaction by path is cheap; the deep scrub below catches everything else.
    redact: {
      paths: [
        'req.headers.cookie',
        'req.headers.authorization',
        'req.headers["x-api-key"]',
        'res.headers["set-cookie"]',
      ],
      censor: '[REDACTED]',
    },
    formatters: {
      log: (obj) => scrub(obj) as Record<string, unknown>,
    },
    hooks: {
      // Scrub the message and interpolation arguments too (Nest passes strings).
      logMethod(args, method) {
        const clean = args.map((a) => (typeof a === 'string' ? scrubString(a) : scrub(a)));
        return method.apply(this, clean as Parameters<typeof method>);
      },
    },
    ...(cfg.NODE_ENV === 'development' && cfg.LOG_PRETTY
      ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
      : {}),
  };
}

/** Provides LOG_DESTINATION (null = stdout). Tests override it with an in-memory stream. */
@Global()
@Module({
  providers: [{ provide: LOG_DESTINATION, useValue: null }],
  exports: [LOG_DESTINATION],
})
export class LogDestinationModule {}

@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [LogDestinationModule],
      inject: [APP_CONFIG, LOG_DESTINATION],
      useFactory: (cfg: AppConfig, destination: DestinationStream | null) => {
        const options = {
          ...loggerOptions(cfg),
          genReqId: requestId,
          autoLogging: { ignore: (req: IncomingMessage) => req.url === '/api/v1/health' },
          serializers: {
            req: (req: { id: string; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              url: scrubString(req.url),
            }),
            res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          },
        };
        return { pinoHttp: destination ? [options, destination] : options };
      },
    }),
  ],
})
export class LoggingModule {}
