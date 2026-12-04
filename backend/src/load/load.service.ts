import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { Category } from '../catalog/category.entity.js';
import { Product } from '../catalog/product.entity.js';
import { Subcategory } from '../catalog/subcategory.entity.js';
import { User } from '../users/user.entity.js';
import { buildCatalogPlan } from './catalog-plan.js';
import type { LoadSummary } from './load-summary.js';
import { ProductLoadRow } from './product-load-row.entity.js';

const BCRYPT_COST = 10;

const SEED_USERS = [
  { username: 'admin@prueba.local', password: 'Admin123!', role: 'admin' },
  {
    username: 'manager@prueba.local',
    password: 'Manager123!',
    role: 'manager',
  },
] as const;

export const DEFAULT_CSV_PATH = path.resolve(
  process.cwd(),
  '../data/productos.csv',
);

@Injectable()
export class LoadService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async run(csvPath: string = DEFAULT_CSV_PATH): Promise<LoadSummary> {
    const content = await readFile(csvPath, 'utf8');
    const plan = buildCatalogPlan(content);

    const hashedUsers = await Promise.all(
      SEED_USERS.map(async (user) => ({
        username: user.username,
        role: user.role,
        passwordHash: await bcrypt.hash(user.password, BCRYPT_COST),
      })),
    );

    const { productsInserted, productsUnchanged } =
      await this.dataSource.transaction(async (manager) => {
        if (plan.categories.length > 0) {
          await manager
            .getRepository(Category)
            .upsert(plan.categories, ['code']);
        }

        if (plan.subcategories.length > 0) {
          await manager
            .createQueryBuilder()
            .insert()
            .into(Subcategory)
            .values(
              plan.subcategories.map((sub) => ({
                code: sub.code,
                name: sub.name,
                category: { code: sub.categoryCode } as Category,
              })),
            )
            .orUpdate(['name', 'category_code'], ['code'])
            .execute();
        }

        const productRepo = manager.getRepository(Product);
        const existingProducts = await productRepo.find({
          select: { id: true, upcCode: true },
        });
        const productIdByUpc = new Map<string, number>(
          existingProducts.map((product) => [product.upcCode, product.id]),
        );

        let inserted = 0;
        let unchanged = 0;

        for (const item of plan.products) {
          if (productIdByUpc.has(item.upcCode)) {
            unchanged += 1;
            continue;
          }

          const insertResult = await productRepo.insert({
            sourceId: item.sourceId || null,
            upcCode: item.upcCode,
            upcDescription: item.upcDescription,
            subcategory: { code: item.subCategoryCode } as Subcategory,
            dateAdded: new Date(item.dateAdded),
            updatedDate: new Date(item.updatedDate),
            addedBy: item.addedBy,
            modifiedBy: item.modifiedBy,
            deletedAt: null,
          });

          const rawId: unknown =
            insertResult.identifiers[0]?.id ??
            insertResult.generatedMaps[0]?.id;
          const insertedId = Number(rawId);
          if (!Number.isInteger(insertedId)) {
            throw new Error(
              `No se obtuvo el id del producto insertado para UPC ${item.upcCode}`,
            );
          }

          productIdByUpc.set(item.upcCode, insertedId);
          inserted += 1;
        }

        await manager
          .createQueryBuilder()
          .delete()
          .from(ProductLoadRow)
          .execute();

        if (plan.lines.length > 0) {
          await manager.getRepository(ProductLoadRow).insert(
            plan.lines.map((line) => {
              const productId =
                line.disposition === 'loaded' && line.upcCode !== null
                  ? (productIdByUpc.get(line.upcCode) ?? null)
                  : null;

              return {
                lineNumber: line.lineNumber,
                rawLine: line.rawLine,
                sourceId: line.sourceId,
                disposition: line.disposition,
                reasons:
                  line.reasons.length > 0 ? line.reasons.join(',') : null,
                notes: line.notes.length > 0 ? line.notes.join(',') : null,
                product:
                  productId !== null ? ({ id: productId } as Product) : null,
              };
            }),
          );
        }

        const userRepo = manager.getRepository(User);
        for (const seedUser of hashedUsers) {
          await userRepo.upsert(
            {
              username: seedUser.username,
              passwordHash: seedUser.passwordHash,
              role: seedUser.role,
            },
            ['username'],
          );
        }

        return { productsInserted: inserted, productsUnchanged: unchanged };
      });

    const duplicateExact = plan.lines.filter(
      (line) => line.disposition === 'duplicate_exact',
    ).length;

    const invalid = plan.lines
      .filter((line) => line.disposition === 'invalid')
      .map((line) => ({
        lineNumber: line.lineNumber,
        sourceId: line.sourceId,
        reasons: line.reasons,
      }));

    const countNote = (note: string): number =>
      plan.lines.filter((line) => line.notes.includes(note)).length;

    return {
      rowsRead: plan.lines.length,
      rawStored: plan.lines.length,
      categories: plan.categories.length,
      subcategories: plan.subcategories.length,
      productsInCatalog: plan.products.length,
      productsInserted,
      productsUpdated: 0,
      productsUnchanged,
      duplicateExact,
      duplicateUpcConflict: plan.conflicts,
      invalid,
      notes: {
        reconstructed: countNote('reconstructed'),
        upcTrimmed: countNote('upc_trimmed'),
        categoryNormalized: countNote('category_normalized'),
        dateNormalized: countNote('date_normalized'),
      },
      usersReady: SEED_USERS.map((user) => user.username),
    };
  }
}
