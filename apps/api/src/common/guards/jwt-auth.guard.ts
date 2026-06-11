import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT Auth Guard - durante la transición Firebase → NestJS,
 * permite requests sin token para operaciones de lectura (GET).
 * Las operaciones de escritura (POST/PATCH/DELETE) siguen requiriendo token.
 *
 * TODO: Después de completar la migración de auth, revertir a strict mode:
 *   export class JwtAuthGuard extends AuthGuard('jwt') {}
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    // Durante transición: si no hay token, dejar pasar GETs
    if (!authHeader && request.method === 'GET') {
      return true;
    }

    return super.canActivate(context);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  handleRequest(err: any, user: any, _info: any, _context?: any, _status?: any) {
    if (err || !user) {
      return null;
    }
    return user;
  }
}
