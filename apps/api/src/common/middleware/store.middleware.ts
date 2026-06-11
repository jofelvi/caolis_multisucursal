import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

// Extiende el Request de Express para incluir storeId
declare global {
  namespace Express {
    interface Request {
      storeId?: string;
    }
  }
}

@Injectable()
export class StoreMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    // Prioridad: header X-Store-Id > query param storeId > default "arena"
    const storeId =
      (req.headers['x-store-id'] as string) ||
      (req.query?.storeId as string) ||
      'arena';

    req.storeId = storeId;
    next();
  }
}
