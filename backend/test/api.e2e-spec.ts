import 'reflect-metadata';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/common/configure-app.js';
import { LoadService } from '../src/load/load.service.js';

const CSV_PATH = path.resolve(process.cwd(), '../data/productos.csv');

interface ProductBody {
  id: number;
  sourceId: string | null;
  upcCode: string;
  upcDescription: string;
  categoryCode: string;
  subCategoryCode: string;
  dateAdded: string;
  updatedDate: string;
  addedBy: string;
  modifiedBy: string;
}

interface CategoryBody {
  code: string;
  name: string;
}

interface SubcategoryBody {
  code: string;
  name: string;
  categoryCode: string;
}

describe('Catalog API (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let adminToken: string;

  async function login(username: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  function authedGet(route: string, token: string = adminToken) {
    return request(app.getHttpServer())
      .get(route)
      .set('Authorization', `Bearer ${token}`);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ logger: ['error'] });
    configureApp(app);

    dataSource = app.get(DataSource);
    await dataSource.runMigrations();

    const loadService = app.get(LoadService);
    await loadService.run(CSV_PATH);

    await app.init();

    adminToken = await login('admin@prueba.local', 'Admin123!');
  }, 30_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('lista con fecha UTC, orden por id ASC y distingue el cero a la izquierda', async () => {
    const res = await authedGet('/products');
    expect(res.status).toBe(200);

    const products = res.body as ProductBody[];
    expect(products).toHaveLength(112);

    const ids = products.map((p) => p.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));

    const upcs = products.map((p) => p.upcCode);
    expect(upcs).toContain('010433218194');
    expect(upcs).toContain('10433218194');
    expect(upcs).not.toContain('4.24E+11');

    const first = products.find((p) => p.sourceId === '1');
    expect(first).toBeDefined();
    expect(first?.upcCode).toBe('795106933306');
    expect(first?.dateAdded).toBe('2025-11-26T17:03:38Z');
    expect(first?.updatedDate).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
    );
    expect(first?.categoryCode).toBe('BEB');
    expect(first?.subCategoryCode).toBe('BEB-ENE');
    expect(first?.addedBy).toBe('dhernandez');
    expect(first?.modifiedBy).toBe('kmartinez');
    expect(
      Object.keys(first as unknown as Record<string, unknown>).sort(),
    ).toEqual([
      'addedBy',
      'categoryCode',
      'dateAdded',
      'id',
      'modifiedBy',
      'sourceId',
      'subCategoryCode',
      'upcCode',
      'upcDescription',
      'updatedDate',
    ]);
  });

  it('consulta un producto por id, valida id numerico y oculta bajas logicas', async () => {
    const listRes = await authedGet('/products');
    expect(listRes.status).toBe(200);
    const products = listRes.body as ProductBody[];
    const target = products.find((p) => p.sourceId === '1');
    expect(target).toBeDefined();
    const targetId = target!.id;

    const detailRes = await authedGet(`/products/${targetId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body).toEqual(target);
    expect('deletedAt' in (detailRes.body as Record<string, unknown>)).toBe(
      false,
    );

    const invalidIdRes = await authedGet('/products/abc');
    expect(invalidIdRes.status).toBe(400);

    await dataSource.query(
      `UPDATE products SET deleted_at = NOW() WHERE id = $1`,
      [targetId],
    );
    try {
      const deletedDetailRes = await authedGet(`/products/${targetId}`);
      expect(deletedDetailRes.status).toBe(404);
      expect(deletedDetailRes.body).toEqual({
        message: 'El producto no existe',
      });

      const listAfterDeleteRes = await authedGet('/products');
      expect(listAfterDeleteRes.status).toBe(200);
      const activeProducts = listAfterDeleteRes.body as ProductBody[];
      expect(activeProducts).toHaveLength(111);
      expect(activeProducts.some((p) => p.id === targetId)).toBe(false);
    } finally {
      await dataSource.query(
        `UPDATE products SET deleted_at = NULL WHERE id = $1`,
        [targetId],
      );
    }
  });

  it('exige Bearer, no autentica con el body y permite lectura a manager', async () => {
    const managerToken = await login('manager@prueba.local', 'Manager123!');

    const noAuthProducts = await request(app.getHttpServer()).get('/products');
    expect(noAuthProducts.status).toBe(401);
    expect(noAuthProducts.body).toEqual({ message: 'No autenticado' });

    const bodyTokenProducts = await request(app.getHttpServer())
      .get('/products')
      .send({ token: managerToken });
    expect(bodyTokenProducts.status).toBe(401);
    expect(bodyTokenProducts.body).toEqual({ message: 'No autenticado' });

    const noAuthCategories = await request(app.getHttpServer()).get(
      '/categories',
    );
    expect(noAuthCategories.status).toBe(401);

    const managerProductsRes = await authedGet('/products', managerToken);
    expect(managerProductsRes.status).toBe(200);
    const firstId = (managerProductsRes.body as ProductBody[])[0]?.id;
    expect(typeof firstId).toBe('number');

    expect((await authedGet(`/products/${firstId}`, managerToken)).status).toBe(
      200,
    );
    expect((await authedGet('/categories', managerToken)).status).toBe(200);
    expect(
      (await authedGet('/categories/LAC/subcategories', managerToken)).status,
    ).toBe(200);
  });

  it('devuelve 404 de producto y de categoria', async () => {
    const missingProduct = await authedGet('/products/999999');
    expect(missingProduct.status).toBe(404);
    expect(missingProduct.body).toEqual({ message: 'El producto no existe' });

    const missingCategory = await authedGet(
      '/categories/NO-EXISTE/subcategories',
    );
    expect(missingCategory.status).toBe(404);
    expect(missingCategory.body).toEqual({ message: 'La categoría no existe' });
  });

  it('lista las 5 categorias ordenadas por codigo', async () => {
    const res = await authedGet('/categories');
    expect(res.status).toBe(200);

    const categories = res.body as CategoryBody[];
    expect(categories.map((c) => c.code)).toEqual([
      'BEB',
      'LAC',
      'LIM',
      'PAN',
      'SNK',
    ]);
    for (const category of categories) {
      expect(
        Object.keys(category as unknown as Record<string, unknown>).sort(),
      ).toEqual(['code', 'name']);
      expect(typeof category.name).toBe('string');
      expect(category.name.length).toBeGreaterThan(0);
    }
  });

  it('lista las subcategorias de la categoria y normaliza minusculas y espacios', async () => {
    const upperRes = await authedGet('/categories/LAC/subcategories');
    expect(upperRes.status).toBe(200);
    const upperSubs = upperRes.body as SubcategoryBody[];
    expect(upperSubs.map((s) => s.code)).toEqual([
      'LAC-LEC',
      'LAC-QUE',
      'LAC-YOG',
    ]);
    for (const sub of upperSubs) {
      expect(
        Object.keys(sub as unknown as Record<string, unknown>).sort(),
      ).toEqual(['categoryCode', 'code', 'name']);
      expect(sub.categoryCode).toBe('LAC');
    }

    const lowerRes = await authedGet('/categories/lac/subcategories');
    expect(lowerRes.status).toBe(200);
    expect((lowerRes.body as SubcategoryBody[]).map((s) => s.code)).toEqual([
      'LAC-LEC',
      'LAC-QUE',
      'LAC-YOG',
    ]);

    const paddedRes = await authedGet('/categories/%20lac%20/subcategories');
    expect(paddedRes.status).toBe(200);
    expect((paddedRes.body as SubcategoryBody[]).map((s) => s.code)).toEqual([
      'LAC-LEC',
      'LAC-QUE',
      'LAC-YOG',
    ]);
  });
});
