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

  afterEach(async () => {
    await dataSource.query(
      `DELETE FROM products WHERE upc_code IN ('000000000099', '000000000098')`,
    );
  });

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

  it('el manager no escribe y el admin no puede pisar un UPC ni falsear la auditoria', async () => {
    const managerToken = await login('manager@prueba.local', 'Manager123!');
    const admin = await login('admin@prueba.local', 'Admin123!');
    const validBody = {
      upcCode: '000000000099',
      upcDescription: 'Agua prueba',
      categoryCode: 'BEB',
      subCategoryCode: 'BEB-AGU',
    };

    const managerList = await authedGet('/products', managerToken);
    expect(managerList.status).toBe(200);
    const existingId = (managerList.body as ProductBody[])[0]!.id;

    const forbiddenPost = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${managerToken}`)
      .send(validBody);
    expect(forbiddenPost.status).toBe(403);
    expect(forbiddenPost.body).toEqual({
      message: 'No tiene permiso para esta operación',
    });

    const forbiddenPatch = await request(app.getHttpServer())
      .patch(`/products/${existingId}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send(validBody);
    expect(forbiddenPatch.status).toBe(403);
    expect(forbiddenPatch.body).toEqual({
      message: 'No tiene permiso para esta operación',
    });

    const forbiddenDelete = await request(app.getHttpServer())
      .delete(`/products/${existingId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(forbiddenDelete.status).toBe(403);
    expect(forbiddenDelete.body).toEqual({
      message: 'No tiene permiso para esta operación',
    });

    const created = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '  000000000099  ',
        upcDescription: '  Agua prueba  ',
        categoryCode: '  beb  ',
        subCategoryCode: '  beb-agu  ',
        sourceId: '999',
        dateAdded: '2000-01-01T00:00:00Z',
        updatedDate: '2000-01-01T00:00:00Z',
        addedBy: 'intruso',
        modifiedBy: 'intruso',
        deletedAt: '2020-01-01T00:00:00Z',
        token: admin,
      });

    expect(created.status).toBe(201);
    expect(created.body.upcCode).toBe('000000000099');
    expect(created.body.upcDescription).toBe('Agua prueba');
    expect(created.body.categoryCode).toBe('BEB');
    expect(created.body.subCategoryCode).toBe('BEB-AGU');
    expect(created.body.sourceId).toBeNull();
    expect(created.body.addedBy).toBe('admin@prueba.local');
    expect(created.body.modifiedBy).toBe('admin@prueba.local');
    expect(created.body.dateAdded).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
    );
    expect(created.body.updatedDate).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
    );
    expect(created.body.dateAdded).not.toBe('2000-01-01T00:00:00Z');
    expect(created.body.updatedDate).not.toBe('2000-01-01T00:00:00Z');
    expect('deletedAt' in (created.body as Record<string, unknown>)).toBe(
      false,
    );

    const createdDetail = await authedGet(`/products/${created.body.id}`, admin);
    expect(createdDetail.status).toBe(200);
    expect(createdDetail.body.upcCode).toBe('000000000099');

    const emptyDescription = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(emptyDescription.status).toBe(201);
    expect(emptyDescription.body.upcDescription).toBe('');

    const clash = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ ...validBody, upcCode: '010433218194' });
    expect(clash.status).toBe(409);
    expect(clash.body).toEqual({ message: 'El código UPC ya existe' });

    const removed = await request(app.getHttpServer())
      .delete(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${admin}`);
    expect(removed.status).toBe(204);

    const dbRows = (await dataSource.query(
      `SELECT id, upc_code, deleted_at, modified_by FROM products WHERE id = $1`,
      [created.body.id],
    )) as Array<{
      id: number;
      upc_code: string;
      deleted_at: Date | null;
      modified_by: string;
    }>;
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0]!.deleted_at).not.toBeNull();
    expect(dbRows[0]!.modified_by).toBe('admin@prueba.local');

    const categoriesAfterDelete = (await dataSource.query(
      `SELECT code FROM categories WHERE code = 'BEB'`,
    )) as Array<{ code: string }>;
    const subcategoriesAfterDelete = (await dataSource.query(
      `SELECT code FROM subcategories WHERE code = 'BEB-AGU'`,
    )) as Array<{ code: string }>;
    expect(categoriesAfterDelete).toHaveLength(1);
    expect(subcategoriesAfterDelete).toHaveLength(1);

    const deletedDetail = await authedGet(`/products/${created.body.id}`, admin);
    expect(deletedDetail.status).toBe(404);
    expect(deletedDetail.body).toEqual({ message: 'El producto no existe' });

    const listAfterDelete = await authedGet('/products', admin);
    expect(listAfterDelete.status).toBe(200);
    expect(
      (listAfterDelete.body as ProductBody[]).some(
        (p) => p.id === created.body.id,
      ),
    ).toBe(false);

    const secondDelete = await request(app.getHttpServer())
      .delete(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${admin}`);
    expect(secondDelete.status).toBe(404);
    expect(secondDelete.body).toEqual({ message: 'El producto no existe' });

    const patchSoftDeleted = await request(app.getHttpServer())
      .patch(`/products/${created.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .send(validBody);
    expect(patchSoftDeleted.status).toBe(404);
    expect(patchSoftDeleted.body).toEqual({ message: 'El producto no existe' });

    const occupied = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ ...validBody, upcCode: '000000000099' });
    expect(occupied.status).toBe(409);
    expect(occupied.body).toEqual({ message: 'El código UPC ya existe' });
  });

  it('el admin edita un producto, conserva auditoria de creacion y respeta unicidad de UPC', async () => {
    const admin = await login('admin@prueba.local', 'Admin123!');

    const createdA = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000099',
        upcDescription: 'Producto A',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(createdA.status).toBe(201);

    const changedUpc = await request(app.getHttpServer())
      .patch(`/products/${createdA.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'Producto A cambiado',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(changedUpc.status).toBe(200);
    expect(changedUpc.body.upcCode).toBe('000000000098');

    const restoredUpc = await request(app.getHttpServer())
      .patch(`/products/${createdA.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000099',
        upcDescription: 'Producto A',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(restoredUpc.status).toBe(200);
    expect(restoredUpc.body.upcCode).toBe('000000000099');

    const createdB = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'Producto B',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(createdB.status).toBe(201);

    await dataSource.query(
      `UPDATE products
       SET date_added = $1, updated_date = $2, added_by = $3, modified_by = $4
       WHERE id = $5`,
      [
        '2024-05-01T10:00:00Z',
        '2024-05-01T10:00:00Z',
        'creador_original',
        'editor_anterior',
        createdA.body.id,
      ],
    );

    const updatedSameUpc = await request(app.getHttpServer())
      .patch(`/products/${createdA.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000099',
        upcDescription: '  Leche entera  ',
        categoryCode: 'lac',
        subCategoryCode: 'lac-lec',
        dateAdded: '1999-01-01T00:00:00Z',
        updatedDate: '1999-01-01T00:00:00Z',
        addedBy: 'intruso',
        modifiedBy: 'intruso',
        token: admin,
      });

    expect(updatedSameUpc.status).toBe(200);
    expect(updatedSameUpc.body.upcCode).toBe('000000000099');
    expect(updatedSameUpc.body.upcDescription).toBe('Leche entera');
    expect(updatedSameUpc.body.categoryCode).toBe('LAC');
    expect(updatedSameUpc.body.subCategoryCode).toBe('LAC-LEC');
    expect(updatedSameUpc.body.dateAdded).toBe('2024-05-01T10:00:00Z');
    expect(updatedSameUpc.body.addedBy).toBe('creador_original');
    expect(updatedSameUpc.body.updatedDate).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
    );
    expect(updatedSameUpc.body.updatedDate).not.toBe('2024-05-01T10:00:00Z');
    expect(updatedSameUpc.body.updatedDate).not.toBe('1999-01-01T00:00:00Z');
    expect(updatedSameUpc.body.modifiedBy).toBe('admin@prueba.local');
    expect('deletedAt' in (updatedSameUpc.body as Record<string, unknown>)).toBe(
      false,
    );

    const clashActive = await request(app.getHttpServer())
      .patch(`/products/${createdA.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'Choque activo',
        categoryCode: 'LAC',
        subCategoryCode: 'LAC-LEC',
      });
    expect(clashActive.status).toBe(409);
    expect(clashActive.body).toEqual({ message: 'El código UPC ya existe' });

    const deleteB = await request(app.getHttpServer())
      .delete(`/products/${createdB.body.id}`)
      .set('Authorization', `Bearer ${admin}`);
    expect(deleteB.status).toBe(204);

    const clashDeleted = await request(app.getHttpServer())
      .patch(`/products/${createdA.body.id}`)
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'Choque con baja',
        categoryCode: 'LAC',
        subCategoryCode: 'LAC-LEC',
      });
    expect(clashDeleted.status).toBe(409);
    expect(clashDeleted.body).toEqual({ message: 'El código UPC ya existe' });

    const patchMissing = await request(app.getHttpServer())
      .patch('/products/999999')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000099',
        upcDescription: 'No existe',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(patchMissing.status).toBe(404);
    expect(patchMissing.body).toEqual({ message: 'El producto no existe' });

    const deleteMissing = await request(app.getHttpServer())
      .delete('/products/999999')
      .set('Authorization', `Bearer ${admin}`);
    expect(deleteMissing.status).toBe(404);
    expect(deleteMissing.body).toEqual({ message: 'El producto no existe' });
  });

  it('rechaza la subcategoria de otra categoria, campos obligatorios, formato UPC y rutas no expuestas', async () => {
    const admin = await login('admin@prueba.local', 'Admin123!');

    const mismatch = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'x',
        categoryCode: 'BEB',
        subCategoryCode: 'LAC-LEC',
      });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body).toEqual({
      message: 'Datos inválidos',
      errors: [
        {
          field: 'subCategoryCode',
          message: 'La subcategoría no pertenece a la categoría indicada',
        },
      ],
    });

    const missingCategory = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'x',
        categoryCode: 'NOEX',
        subCategoryCode: 'NOEX-1',
      });
    expect(missingCategory.status).toBe(400);
    expect(missingCategory.body).toEqual({
      message: 'Datos inválidos',
      errors: [
        {
          field: 'categoryCode',
          message: 'La categoría no existe',
        },
      ],
    });

    const missing = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ upcDescription: 'x' });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toBe('Datos inválidos');
    expect(missing.body.errors).toEqual(
      expect.arrayContaining([
        { field: 'upcCode', message: 'El código UPC es obligatorio' },
        { field: 'categoryCode', message: 'La categoría es obligatoria' },
        { field: 'subCategoryCode', message: 'La subcategoría es obligatoria' },
      ]),
    );
    expect(missing.body.errors).toHaveLength(3);

    const invalidUpc = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '12345',
        upcDescription: 'x',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(invalidUpc.status).toBe(400);
    expect(invalidUpc.body).toEqual({
      message: 'Datos inválidos',
      errors: [
        {
          field: 'upcCode',
          message: 'El código UPC debe tener 11 o 12 dígitos',
        },
      ],
    });

    const tooLongDescription = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'a'.repeat(501),
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(tooLongDescription.status).toBe(400);
    expect(tooLongDescription.body).toEqual({
      message: 'Datos inválidos',
      errors: [
        {
          field: 'upcDescription',
          message: 'La descripción no puede exceder 500 caracteres',
        },
      ],
    });

    const putRes = await request(app.getHttpServer())
      .put('/products/1')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        upcCode: '000000000098',
        upcDescription: 'x',
        categoryCode: 'BEB',
        subCategoryCode: 'BEB-AGU',
      });
    expect(putRes.status).toBe(404);

    const getDeleteRes = await authedGet('/products/1/delete', admin);
    expect(getDeleteRes.status).toBe(404);
  });

  it('reporta la base', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });
});
