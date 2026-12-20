import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const MASK = '***';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Clients can put personal data anywhere, so only names listed here and UUIDs
// are logged. A new route or field shows up as *** until it is added.
const ROUTES = ['', 'api', 'farmer', 'farm', 'dashboard', 'totalizers'];
const QUERY_PARAMS = ['farmer'];
const BODY_FIELDS = [
  'name',
  'document',
  'city',
  'state',
  'totalArea',
  'vegetationArea',
  'farmerId',
  'crops',
];

function maskUnknown(value: string, known: string[]): string {
  return known.includes(value) ? value : MASK;
}

function maskId(value: unknown): string {
  return typeof value === 'string' && UUID.test(value) ? value : MASK;
}

function maskPath(url: string): string {
  return url
    .split('?')[0]
    .split('/')
    .map((part) => (ROUTES.includes(part) ? part : maskId(part)))
    .join('/');
}

function maskQuery(query: Request['query']): string {
  const entries = Object.entries(query).map(([name, value]) => [
    maskUnknown(name, QUERY_PARAMS),
    maskId(value),
  ]);
  return JSON.stringify(Object.fromEntries(entries));
}

function bodyFields(body: unknown): string {
  return JSON.stringify(
    Object.keys(body ?? {}).map((name) => maskUnknown(name, BODY_FIELDS)),
  );
}

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, query, body } = req;

    const startTime = Date.now();

    res.on('finish', () => {
      const { statusCode } = res;
      const duration = Date.now() - startTime;

      this.logger.log(
        `${method} ${maskPath(originalUrl)} - Status: ${statusCode} - Time: ${duration}ms\n` +
          `Query: ${maskQuery(query)}\n` +
          `Body fields: ${bodyFields(body)}`,
      );
    });

    next();
  }
}
