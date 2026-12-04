import 'reflect-metadata';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { Category } from '../catalog/category.entity.js';
import { Product } from '../catalog/product.entity.js';
import { Subcategory } from '../catalog/subcategory.entity.js';
import { ProductLoadRow } from '../load/product-load-row.entity.js';
import { User } from '../users/user.entity.js';
import { InitCatalog1764900000000 } from './migrations/1764900000000-InitCatalog.js';

loadEnv({ path: path.resolve(process.cwd(), '../.env') });

export function createDataSourceOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    synchronize: false,
    migrationsRun: true,
    entities: [Category, Subcategory, Product, User, ProductLoadRow],
    migrations: [InitCatalog1764900000000],
  };
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set');
}

export const AppDataSource = new DataSource(
  createDataSourceOptions(databaseUrl),
);
