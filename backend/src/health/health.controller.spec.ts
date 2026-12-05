import 'reflect-metadata';
import {
  HttpStatus,
  INestApplication,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('responde ok cuando SELECT 1 tiene exito', async () => {
    const query = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
    const dataSource = { query } as unknown as DataSource;
    const controller = new HealthController(dataSource);

    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('lanza ServiceUnavailableException 503 sin filtrar detalles cuando SELECT 1 falla', async () => {
    const query = vi
      .fn()
      .mockRejectedValue(new Error('ECONNREFUSED postgres://secret@db:5432'));
    const dataSource = { query } as unknown as DataSource;
    const controller = new HealthController(dataSource);

    const error = await controller.check().catch((err: unknown) => err);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith('SELECT 1');
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const httpError = error as ServiceUnavailableException;
    expect(httpError.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(httpError.getResponse()).toEqual({
      status: 'error',
      database: 'down',
    });
    expect(JSON.stringify(httpError.getResponse())).not.toContain(
      'ECONNREFUSED',
    );
  });

  it('devuelve HTTP 503 con cuerpo exacto a traves de AllExceptionsFilter cuando falla la base', async () => {
    const query = vi.fn().mockRejectedValue(new Error('connection terminated'));
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DataSource,
          useValue: { query },
        },
      ],
    }).compile();

    const app: INestApplication = moduleRef.createNestApplication({
      logger: ['error'],
    });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    try {
      const res = await request(app.getHttpServer()).get('/health');
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ status: 'error', database: 'down' });
    } finally {
      await app.close();
    }
  });
});
