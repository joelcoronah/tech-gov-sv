import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { type AuthUser, isUserRole } from './auth-user.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

interface AuthenticatedRequest {
  headers?: {
    authorization?: string | string[];
  };
  user?: AuthUser;
}

const UNAUTHENTICATED_BODY = { message: 'No autenticado' } as const;

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector)
    private readonly reflector: Reflector,
    @Inject(JwtService)
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request.headers?.authorization);
    if (!token) {
      throw new UnauthorizedException(UNAUTHENTICATED_BODY);
    }

    let rawPayload: unknown;
    try {
      rawPayload = await this.jwtService.verifyAsync<Record<string, unknown>>(
        token,
        {
          algorithms: ['HS256'],
        },
      );
    } catch {
      throw new UnauthorizedException(UNAUTHENTICATED_BODY);
    }

    const authUser = this.parseAuthUser(rawPayload);
    if (!authUser) {
      throw new UnauthorizedException(UNAUTHENTICATED_BODY);
    }

    request.user = authUser;
    return true;
  }

  private extractBearerToken(
    authorization: string | string[] | undefined,
  ): string | null {
    if (typeof authorization !== 'string') {
      return null;
    }
    const parts = authorization.trim().split(/\s+/);
    if (
      parts.length !== 2 ||
      parts[0].toLowerCase() !== 'bearer' ||
      parts[1].length === 0
    ) {
      return null;
    }
    return parts[1];
  }

  private parseAuthUser(payload: unknown): AuthUser | null {
    if (typeof payload !== 'object' || payload === null) {
      return null;
    }

    const record = payload as Record<string, unknown>;
    const { sub, username, role } = record;

    if (typeof sub !== 'string' || !/^\d+$/.test(sub)) {
      return null;
    }
    const userId = Number(sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return null;
    }

    if (typeof username !== 'string' || username.length === 0) {
      return null;
    }

    if (!isUserRole(role)) {
      return null;
    }

    return { userId, username, role };
  }
}
