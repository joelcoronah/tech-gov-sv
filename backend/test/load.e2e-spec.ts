import 'reflect-metadata';
import path from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { LoadService } from '../src/load/load.service.js';

const CSV_PATH = path.resolve(process.cwd(), '../data/productos.csv');
const EXTRA_UPC = '000000000097';

describe('LoadService (e2e)', () => {
  let app: INestApplicationContext;
  let loadService: LoadService;
  let dataSource: DataSource;

  beforeAll(async () => {
    app = await NestFactory.createApplicationContext(AppModule, {
      logger: ['error'],
    });
    loadService = app.get(LoadService);
    dataSource = app.get(DataSource);
  }, 30_000);

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.query(`DELETE FROM products WHERE upc_code = $1`, [
        EXTRA_UPC,
      ]);
      await dataSource.query(
        `UPDATE products SET upc_description = $1 WHERE source_id = '1'`,
        ['Bebida Energizante Sin Azúcar 473ml Pack 6'],
      );
      await dataSource.query(
        `UPDATE products SET deleted_at = NULL WHERE upc_code = '930103105183'`,
      );
    }
    if (app) {
      await app.close();
    }
  });

  it('carga el CSV en una base vacia, enlaza filas crudas y crea usuarios con bcrypt costo 10', async () => {
    await dataSource.query(
      `TRUNCATE TABLE product_load_rows, products, subcategories, categories, users RESTART IDENTITY CASCADE`,
    );

    const summary = await loadService.run(CSV_PATH);

    expect(summary).toEqual({
      rowsRead: 120,
      rawStored: 120,
      categories: 5,
      subcategories: 17,
      productsInCatalog: 112,
      productsInserted: 112,
      productsUpdated: 0,
      productsUnchanged: 0,
      duplicateExact: 1,
      duplicateUpcConflict: [
        {
          upcCode: '731135748917',
          keptSourceId: '9',
          keptDescription: 'Jugo de Naranja 1L Pack 6',
          skippedSourceId: '101',
          skippedDescription: 'Jugo de Naranja Natural 1L',
        },
      ],
      invalid: [
        { lineNumber: 39, sourceId: '104', reasons: ['invalid_upc'] },
        { lineNumber: 45, sourceId: '105', reasons: ['invalid_upc'] },
        {
          lineNumber: 81,
          sourceId: '112',
          reasons: ['subcategory_category_mismatch'],
        },
        { lineNumber: 86, sourceId: '113', reasons: ['missing_category'] },
        { lineNumber: 91, sourceId: '114', reasons: ['missing_subcategory'] },
        { lineNumber: 101, sourceId: '115', reasons: ['invalid_date'] },
      ],
      notes: {
        reconstructed: 1,
        upcTrimmed: 1,
        categoryNormalized: 1,
        dateNormalized: 1,
      },
      usersReady: ['admin@prueba.local', 'manager@prueba.local'],
    });

    const rawStats: Array<{
      total: string;
      loaded_linked: string;
      non_loaded_linked: string;
    }> = await dataSource.query(`
      SELECT
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE disposition = 'loaded' AND product_id IS NOT NULL)::text AS loaded_linked,
        COUNT(*) FILTER (WHERE disposition <> 'loaded' AND product_id IS NOT NULL)::text AS non_loaded_linked
      FROM product_load_rows
    `);
    expect(rawStats[0]).toEqual({
      total: '120',
      loaded_linked: '112',
      non_loaded_linked: '0',
    });

    const users: Array<{
      username: string;
      password_hash: string;
      role: string;
    }> = await dataSource.query(
      `SELECT username, password_hash, role FROM users ORDER BY username ASC`,
    );
    expect(users).toHaveLength(2);
    expect(users[0].username).toBe('admin@prueba.local');
    expect(users[0].role).toBe('admin');
    expect(users[0].password_hash).not.toContain('Admin123!');
    expect(users[0].password_hash).toMatch(/^\$2[aby]\$10\$/);
    expect(await bcrypt.compare('Admin123!', users[0].password_hash)).toBe(
      true,
    );

    expect(users[1].username).toBe('manager@prueba.local');
    expect(users[1].role).toBe('manager');
    expect(users[1].password_hash).not.toContain('Manager123!');
    expect(users[1].password_hash).toMatch(/^\$2[aby]\$10\$/);
    expect(await bcrypt.compare('Manager123!', users[1].password_hash)).toBe(
      true,
    );
  });

  it('recarga de forma idempotente sin sobrescribir cambios, revivir bajas logicas ni borrar productos externos', async () => {
    await dataSource.query(`DELETE FROM products WHERE upc_code = $1`, [
      EXTRA_UPC,
    ]);
    await loadService.run(CSV_PATH);

    const editedDescription = 'Descripción editada por admin';
    await dataSource.query(
      `UPDATE products SET upc_description = $1 WHERE source_id = '1'`,
      [editedDescription],
    );
    await dataSource.query(
      `UPDATE products SET deleted_at = NOW() WHERE upc_code = '930103105183'`,
    );
    await dataSource.query(
      `INSERT INTO products (source_id, upc_code, upc_description, subcategory_code, date_added, updated_date, added_by, modified_by)
       VALUES (NULL, $1, 'Producto Externo API', 'BEB-AGU', NOW(), NOW(), 'admin@prueba.local', 'admin@prueba.local')`,
      [EXTRA_UPC],
    );

    const summary = await loadService.run(CSV_PATH);

    expect(summary.productsInserted).toBe(0);
    expect(summary.productsUpdated).toBe(0);
    expect(summary.productsUnchanged).toBe(112);
    expect(summary.rawStored).toBe(120);
    expect(summary.duplicateExact).toBe(1);
    expect(summary.duplicateUpcConflict).toHaveLength(1);
    expect(summary.duplicateUpcConflict[0].upcCode).toBe('731135748917');

    const editedRows: Array<{ upc_description: string }> =
      await dataSource.query(
        `SELECT upc_description FROM products WHERE source_id = '1'`,
      );
    expect(editedRows).toEqual([{ upc_description: editedDescription }]);

    const cerealRows: Array<{ id: number; deleted_at: Date | null }> =
      await dataSource.query(
        `SELECT id, deleted_at FROM products WHERE upc_code = '930103105183'`,
      );
    expect(cerealRows).toHaveLength(1);
    expect(cerealRows[0].deleted_at).not.toBeNull();

    const extraRows: Array<{ upc_code: string }> = await dataSource.query(
      `SELECT upc_code FROM products WHERE upc_code = $1`,
      [EXTRA_UPC],
    );
    expect(extraRows).toEqual([{ upc_code: EXTRA_UPC }]);

    const rawCount: Array<{ count: string; cereal_product_id: number | null }> =
      await dataSource.query(`
        SELECT
          (SELECT COUNT(*)::text FROM product_load_rows) AS count,
          (SELECT product_id FROM product_load_rows WHERE line_number = 116) AS cereal_product_id
      `);
    expect(rawCount[0]).toEqual({
      count: '120',
      cereal_product_id: cerealRows[0].id,
    });
  });
});
