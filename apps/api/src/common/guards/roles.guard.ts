import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    // Durante transición Firebase → NestJS: si no hay usuario autenticado,
    // dejar pasar (el JwtAuthGuard ya permite GETs sin token)
    // TODO: Revertir después de migrar auth completamente
    if (!user) {
      return true;
    }

    return requiredRoles.some((role) => user?.role === role);
  }
}
