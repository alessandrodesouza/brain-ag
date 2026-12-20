import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// A CPF/CNPJ always has digits, so only UUIDs may keep theirs.
function mask(value: string): string {
  return /\d/.test(value) && !UUID.test(value) ? '***' : value;
}

function maskPath(url: string): string {
  return url.split('?')[0].split('/').map(mask).join('/');
}

function maskQuery(query: Request['query']): string {
  const entries = Object.entries(query).map(([name, value]) => [
    mask(name),
    typeof value === 'string' ? mask(value) : '***',
  ]);
  return JSON.stringify(Object.fromEntries(entries));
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
          `Body fields: ${JSON.stringify(Object.keys(body ?? {}).map(mask))}`,
      );
    });

    next();
  }
}
