import { ArgumentsHost, HttpException, Logger } from '@nestjs/common';
import { afterEach } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { corsOptions } from './cors-options.js';

class TestHttpHost {
  readonly response = {
    statusCode: undefined as number | undefined,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };

  switchToHttp() {
    return {
      getResponse: () => this.response,
      getRequest: () => ({ method: 'GET', url: '/' }),
    };
  }
}

function invokeFilter(exception: unknown): { status: number | undefined; json: unknown } {
  const host = new TestHttpHost();
  new AllExceptionsFilter().catch(exception, host as unknown as ArgumentsHost);
  return { status: host.response.statusCode, json: host.response.body };
}

describe('AllExceptionsFilter', () => {
  it('oculta el detalle de un error no previsto', () => {
    const body = invokeFilter(new Error('password hash exploded'));
    expect(body.status).toBe(500);
    expect(body.json).toEqual({ message: 'Error interno del servidor' });
    expect(JSON.stringify(body.json)).not.toContain('password hash exploded');
  });

  it('deja pasar una HttpException', () => {
    const body = invokeFilter(new HttpException('no autorizado', 401));
    expect(body.status).toBe(401);
    expect(JSON.stringify(body.json)).toContain('no autorizado');
    expect(JSON.stringify(body.json)).not.toContain('Error interno del servidor');
  });

  it('registra el stack de un error no previsto', () => {
    const error = new Error('password hash exploded');
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    invokeFilter(error);
    expect(error.stack).toEqual(expect.any(String));
    expect(errorSpy).toHaveBeenCalledWith(error.message, error.stack);
    errorSpy.mockRestore();
  });
});

describe('corsOptions', () => {
  const previousOrigin = process.env.CORS_ORIGIN;

  afterEach(() => {
    if (previousOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = previousOrigin;
    }
  });

  it('usa el origen del Front', () => {
    process.env.CORS_ORIGIN = 'http://localhost:3001';
    expect(corsOptions().origin).toBe('http://localhost:3001');
    expect(corsOptions().allowedHeaders).toEqual(['Authorization', 'Content-Type']);
  });

  it('usa el origen local si no hay CORS_ORIGIN', () => {
    delete process.env.CORS_ORIGIN;
    expect(corsOptions().origin).toBe('http://localhost:3001');
  });
});
