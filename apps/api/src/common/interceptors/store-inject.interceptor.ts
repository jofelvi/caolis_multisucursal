import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';

/**
 * Interceptor global: inyecta storeId del middleware en el body de
 * todas las requests POST y PATCH. Así el storeId llega al servicio
 * aunque el DTO no lo declare (se agrega después del whitelist).
 */
@Injectable()
export class StoreInjectInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const storeId: string = req.storeId ?? 'arena';

    if ((req.method === 'POST' || req.method === 'PATCH') && req.body && typeof req.body === 'object') {
      // Solo inyectar si el body no lo trae ya (permite override explícito)
      if (!req.body.storeId) {
        req.body.storeId = storeId;
      }
    }

    return next.handle();
  }
}
