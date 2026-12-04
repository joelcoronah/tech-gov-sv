import 'reflect-metadata';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/configure-app.js';
import { LoadService } from '../src/load/load.service.js';

const CSV_PATH = path.resolve(process.cwd(), '../data/productos.csv');

function decodeJwtSegment(
  token: string,
  index: 0 | 1,
): Record<string, unknown> {
  const segment = token.split('.')[index];
  return JSON.parse(
    Buffer.from(segment, 'base64url').toString('utf8'),
  ) as Record<string, unknown>;
}

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let configService: ConfigService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ logger: ['error'] });
    configureApp(app);

    const dataSource = app.get(DataSource);
    await dataSource.runMigrations();

    const loadService = app.get(LoadService);
    await loadService.run(CSV_PATH);

    configService = app.get(ConfigService);

    await app.init();
  }, 30_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('entra y firma rol y caducidad sin usar el secreto del cliente', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Jwt-Secret', 'secreto-del-front')
      .send({ username: 'admin@prueba.local', password: 'Admin123!' });

    expect(res.status).toBe(200);
    expect(typeof res.body.accessToken).toBe('string');

    const token = res.body.accessToken as string;
    const header = decodeJwtSegment(token, 0);
    const payload = decodeJwtSegment(token, 1);

    expect(header.alg).toBe('HS256');
    expect(payload.role).toBe('admin');
    expect(payload.username).toBe('admin@prueba.local');
    expect(typeof payload.sub).toBe('string');
    expect(payload.sub).toMatch(/^\d+$/);
    expect(Number(payload.exp) - Number(payload.iat)).toBe(3600);

    const serverSecret = configService.getOrThrow<string>('JWT_SECRET');
    const serverVerifier = new JwtService({ secret: serverSecret });
    const verified = await serverVerifier.verifyAsync<{
      sub: string;
      username: string;
      role: string;
    }>(token, { algorithms: ['HS256'] });
    expect(verified.username).toBe('admin@prueba.local');
    expect(verified.role).toBe('admin');

    const clientSecretVerifier = new JwtService({
      secret: 'secreto-del-front',
    });
    await expect(
      clientSecretVerifier.verifyAsync(token, { algorithms: ['HS256'] }),
    ).rejects.toThrow();
  });

  it('entra como manager con rol manager', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'manager@prueba.local', password: 'Manager123!' });

    expect(res.status).toBe(200);
    const token = res.body.accessToken as string;
    const header = decodeJwtSegment(token, 0);
    const payload = decodeJwtSegment(token, 1);

    expect(header.alg).toBe('HS256');
    expect(payload.role).toBe('manager');
    expect(payload.username).toBe('manager@prueba.local');
    expect(Number(payload.exp) - Number(payload.iat)).toBe(3600);
  });

  it('no revela la causa del fallo', async () => {
    const unknown = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'nadie@prueba.local', password: 'Admin123!' });
    const bad = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin@prueba.local', password: 'no-es' });

    expect(unknown.status).toBe(401);
    expect(bad.status).toBe(401);
    expect(unknown.body).toEqual({ message: 'Credenciales inválidas' });
    expect(bad.body).toEqual(unknown.body);
  });

  it('devuelve 400 con errores por campo cuando faltan datos o son invalidos', async () => {
    const empty = await request(app.getHttpServer())
      .post('/auth/login')
      .send({});

    expect(empty.status).toBe(400);
    expect(empty.body.message).toBe('Datos inválidos');
    expect(Array.isArray(empty.body.errors)).toBe(true);
    expect(
      (empty.body.errors as Array<{ field: string; message: string }>).map(
        (e) => e.field,
      ),
    ).toEqual(expect.arrayContaining(['username', 'password']));

    const missingPassword = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin@prueba.local' });

    expect(missingPassword.status).toBe(400);
    expect(missingPassword.body.message).toBe('Datos inválidos');
    expect(missingPassword.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'password',
          message: expect.any(String),
        }),
      ]),
    );

    const invalidTypes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 123, password: '' });

    expect(invalidTypes.status).toBe(400);
    expect(invalidTypes.body.message).toBe('Datos inválidos');
    expect(
      (
        invalidTypes.body.errors as Array<{ field: string; message: string }>
      ).map((e) => e.field),
    ).toEqual(expect.arrayContaining(['username', 'password']));
  });

  it('no expone GET /auth/login', async () => {
    const res = await request(app.getHttpServer()).get(
      '/auth/login?username=admin@prueba.local&password=Admin123!',
    );

    expect(res.status).toBe(404);
  });
});
