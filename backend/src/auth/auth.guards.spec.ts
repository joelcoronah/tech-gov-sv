import 'reflect-metadata';
import {
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  INestApplication,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import type { Repository } from 'typeorm';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import type { User } from '../users/user.entity.js';
import { AuthService } from './auth.service.js';
import type { AuthUser } from './auth-user.js';
import { CurrentUser } from './current-user.decorator.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { IS_PUBLIC_KEY, Public } from './public.decorator.js';
import { ROLES_KEY, Roles } from './roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

const TEST_SECRET = 'test-server-secret';

function createHttpContext(options: {
  headers?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
  user?: AuthUser;
  handler?: () => void;
  controllerClass?: new () => unknown;
}): {
  context: ExecutionContext;
  request: {
    headers: Record<string, string | undefined>;
    body: Record<string, unknown>;
    user?: AuthUser;
  };
} {
  const req: {
    headers: Record<string, string | undefined>;
    body: Record<string, unknown>;
    user?: AuthUser;
  } = {
    headers: options.headers ?? {},
    body: options.body ?? {},
    user: options.user,
  };

  const handler = options.handler ?? (() => undefined);
  const controllerClass = options.controllerClass ?? class TestController {};

  const context = {
    getHandler: () => handler,
    getClass: () => controllerClass,
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;

  return { context, request: req };
}

describe('JwtAuthGuard', () => {
  const jwtService = new JwtService({
    secret: TEST_SECRET,
    signOptions: { algorithm: 'HS256', expiresIn: '1h' },
    verifyOptions: { algorithms: ['HS256'] },
  });

  function createGuard(isPublic = false): JwtAuthGuard {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === IS_PUBLIC_KEY ? isPublic : undefined,
      ),
    } as unknown as Reflector;
    return new JwtAuthGuard(reflector, jwtService);
  }

  it('deja pasar rutas marcadas con @Public sin token', async () => {
    const guard = createGuard(true);
    const { context } = createHttpContext({});

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('rechaza con 401 No autenticado si falta el header Authorization aunque venga token en el body', async () => {
    const guard = createGuard(false);
    const validToken = await jwtService.signAsync({
      sub: '1',
      username: 'admin@prueba.local',
      role: 'admin',
    });
    const { context } = createHttpContext({
      headers: { 'x-jwt-secret': 'secreto-del-front' },
      body: { token: validToken },
    });

    const error = await guard.canActivate(context).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toEqual({
      message: 'No autenticado',
    });
  });

  it('rechaza con 401 No autenticado cuando el header Authorization esta malformado', async () => {
    const guard = createGuard(false);
    const malformedHeaders = [
      'Basic dXNlcjpwYXNz',
      'Bearer',
      'Bearer   ',
      'Bearer uno dos',
      '',
    ];

    for (const authorization of malformedHeaders) {
      const { context } = createHttpContext({ headers: { authorization } });
      const error = await guard
        .canActivate(context)
        .catch((err: unknown) => err);
      expect(error).toBeInstanceOf(UnauthorizedException);
      expect((error as UnauthorizedException).getResponse()).toEqual({
        message: 'No autenticado',
      });
    }
  });

  it('rechaza con 401 No autenticado cuando el token esta firmado con otro secreto', async () => {
    const guard = createGuard(false);
    const wrongSecretService = new JwtService({ secret: 'secreto-del-front' });
    const badToken = await wrongSecretService.signAsync({
      sub: '1',
      username: 'admin@prueba.local',
      role: 'admin',
    });
    const { context } = createHttpContext({
      headers: {
        authorization: `Bearer ${badToken}`,
        'x-jwt-secret': 'secreto-del-front',
      },
    });

    const error = await guard.canActivate(context).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toEqual({
      message: 'No autenticado',
    });
  });

  it('rechaza con 401 No autenticado cuando el token esta vencido', async () => {
    const guard = createGuard(false);
    const expiredToken = await jwtService.signAsync(
      {
        sub: '1',
        username: 'admin@prueba.local',
        role: 'admin',
      },
      { expiresIn: -10 },
    );
    const { context } = createHttpContext({
      headers: { authorization: `Bearer ${expiredToken}` },
    });

    const error = await guard.canActivate(context).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toEqual({
      message: 'No autenticado',
    });
  });

  it('rechaza con 401 No autenticado cuando el algoritmo no es HS256 o el payload es invalido', async () => {
    const guard = createGuard(false);
    const hs384Token = await jwtService.signAsync(
      { sub: '1', username: 'admin@prueba.local', role: 'admin' },
      { algorithm: 'HS384' },
    );
    const badRoleToken = await jwtService.signAsync({
      sub: '1',
      username: 'admin@prueba.local',
      role: 'superadmin',
    });
    const badSubToken = await jwtService.signAsync({
      sub: 'abc',
      username: 'admin@prueba.local',
      role: 'admin',
    });
    const zeroSubToken = await jwtService.signAsync({
      sub: '0',
      username: 'admin@prueba.local',
      role: 'admin',
    });

    for (const token of [hs384Token, badRoleToken, badSubToken, zeroSubToken]) {
      const { context } = createHttpContext({
        headers: { authorization: `Bearer ${token}` },
      });
      const error = await guard
        .canActivate(context)
        .catch((err: unknown) => err);
      expect(error).toBeInstanceOf(UnauthorizedException);
      expect((error as UnauthorizedException).getResponse()).toEqual({
        message: 'No autenticado',
      });
    }
  });

  it('adjunta AuthUser en request.user con un token HS256 valido', async () => {
    const guard = createGuard(false);
    const token = await jwtService.signAsync({
      sub: '42',
      username: 'manager@prueba.local',
      role: 'manager',
    });
    const { context, request: req } = createHttpContext({
      headers: {
        authorization: `Bearer ${token}`,
        'x-jwt-secret': 'otro-secreto',
      },
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.user).toEqual({
      userId: 42,
      username: 'manager@prueba.local',
      role: 'manager',
    });
  });
});

describe('RolesGuard', () => {
  function createGuard(roles?: Array<'admin' | 'manager'>): RolesGuard {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? roles : undefined,
      ),
    } as unknown as Reflector;
    return new RolesGuard(reflector);
  }

  it('permite cualquier usuario autenticado cuando no hay @Roles', () => {
    const guard = createGuard(undefined);
    const { context } = createHttpContext({
      user: { userId: 2, username: 'manager@prueba.local', role: 'manager' },
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('permite rutas publicas sin usuario cuando no hay @Roles', () => {
    const guard = createGuard(undefined);
    const { context } = createHttpContext({});

    expect(guard.canActivate(context)).toBe(true);
  });

  it('permite admin en rutas con @Roles("admin")', () => {
    const guard = createGuard(['admin']);
    const { context } = createHttpContext({
      user: { userId: 1, username: 'admin@prueba.local', role: 'admin' },
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('rechaza manager con 403 en rutas con @Roles("admin")', () => {
    const guard = createGuard(['admin']);
    const { context } = createHttpContext({
      user: { userId: 2, username: 'manager@prueba.local', role: 'manager' },
    });

    let caught: unknown;
    try {
      guard.canActivate(context);
    } catch (error: unknown) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ForbiddenException);
    expect((caught as ForbiddenException).getResponse()).toEqual({
      message: 'No tiene permiso para esta operación',
    });
  });

  it('rechaza con 403 si falta user en una ruta con @Roles', () => {
    const guard = createGuard(['admin']);
    const { context } = createHttpContext({});

    let caught: unknown;
    try {
      guard.canActivate(context);
    } catch (error: unknown) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ForbiddenException);
    expect((caught as ForbiddenException).getResponse()).toEqual({
      message: 'No tiene permiso para esta operación',
    });
  });
});

describe('AuthService timing defense', () => {
  it('ejecuta bcrypt.compare contra un hash fijo incluso cuando el usuario no existe', async () => {
    const getOne = vi.fn().mockResolvedValue(null);
    const where = vi.fn().mockReturnValue({ getOne });
    const addSelect = vi.fn().mockReturnValue({ where });
    const userRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({ addSelect }),
    } as unknown as Repository<User>;
    const jwtService = new JwtService({ secret: TEST_SECRET });
    const service = new AuthService(userRepo, jwtService);

    const compareSpy = vi.spyOn(bcrypt, 'compare');
    try {
      const error = await service
        .login('nadie@prueba.local', 'invalid-password-placeholder')
        .catch((err: unknown) => err);

      expect(compareSpy).toHaveBeenCalledTimes(1);
      expect(compareSpy.mock.calls[0]?.[1]).toMatch(/^\$2[aby]\$10\$/);
      expect(error).toBeInstanceOf(UnauthorizedException);
      expect((error as UnauthorizedException).getResponse()).toEqual({
        message: 'Credenciales inválidas',
      });
    } finally {
      compareSpy.mockRestore();
    }
  });
});

@Controller('guard-pipeline-test')
class GuardPipelineTestController {
  @Public()
  @Get('public')
  publicRoute() {
    return { ok: true };
  }

  @Get('any-authenticated')
  anyAuthenticated(@CurrentUser() user: AuthUser) {
    return { user };
  }

  @Roles('admin')
  @Post('admin-only')
  adminOnly(@CurrentUser() user: AuthUser) {
    return { user };
  }
}

describe('APP_GUARD pipeline (JwtAuthGuard -> RolesGuard -> @CurrentUser)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: TEST_SECRET,
          signOptions: { algorithm: 'HS256', expiresIn: '1h' },
          verifyOptions: { algorithms: ['HS256'] },
        }),
      ],
      controllers: [GuardPipelineTestController],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: ['error'] });
    app.useGlobalFilters(new AllExceptionsFilter());
    jwtService = app.get(JwtService);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('permite @Public sin header Authorization', async () => {
    const res = await request(app.getHttpServer()).get(
      '/guard-pipeline-test/public',
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('responde 401 (no 403) en ruta @Roles("admin") sin header Bearer', async () => {
    const res = await request(app.getHttpServer()).post(
      '/guard-pipeline-test/admin-only',
    );
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: 'No autenticado' });
  });

  it('deja pasar a manager en ruta sin @Roles y expone @CurrentUser', async () => {
    const managerToken = await jwtService.signAsync({
      sub: '2',
      username: 'manager@prueba.local',
      role: 'manager',
    });

    const res = await request(app.getHttpServer())
      .get('/guard-pipeline-test/any-authenticated')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        userId: 2,
        username: 'manager@prueba.local',
        role: 'manager',
      },
    });
  });

  it('bloquea manager con 403 en ruta @Roles("admin") y permite admin', async () => {
    const managerToken = await jwtService.signAsync({
      sub: '2',
      username: 'manager@prueba.local',
      role: 'manager',
    });
    const adminToken = await jwtService.signAsync({
      sub: '1',
      username: 'admin@prueba.local',
      role: 'admin',
    });

    const forbidden = await request(app.getHttpServer())
      .post('/guard-pipeline-test/admin-only')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({
      message: 'No tiene permiso para esta operación',
    });

    const allowed = await request(app.getHttpServer())
      .post('/guard-pipeline-test/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(201);
    expect(allowed.body).toEqual({
      user: {
        userId: 1,
        username: 'admin@prueba.local',
        role: 'admin',
      },
    });
  });
});
