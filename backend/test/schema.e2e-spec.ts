import { DataSource } from 'typeorm';
import { AppDataSource } from '../src/database/data-source.js';

const dataSource: DataSource = AppDataSource;

async function columnType(
  table: string,
  column: string,
): Promise<string | undefined> {
  const rows: Array<{ data_type: string }> = await dataSource.query(
    `SELECT data_type
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = $1
       AND column_name = $2`,
    [table, column],
  );
  return rows[0]?.data_type;
}

async function isNullable(table: string, column: string): Promise<boolean> {
  const rows: Array<{ is_nullable: string }> = await dataSource.query(
    `SELECT is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = $1
       AND column_name = $2`,
    [table, column],
  );
  return rows[0]?.is_nullable === 'YES';
}

async function isUnique(table: string, column: string): Promise<boolean> {
  const rows: Array<{ indexdef: string }> = await dataSource.query(
    `SELECT indexdef
     FROM pg_indexes
     WHERE schemaname = 'public'
       AND tablename = $1
       AND indexdef ILIKE '%UNIQUE%'`,
    [table],
  );
  const columnPattern = new RegExp(`\\b${column}\\b`, 'i');
  return rows.some((row) => columnPattern.test(row.indexdef));
}

beforeAll(async () => {
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }
  await dataSource.runMigrations();
}, 30_000);

afterAll(async () => {
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }
});

it('guarda el UPC como texto unico y el id de origen sin unicidad', async () => {
  expect(await columnType('products', 'upc_code')).toBe('character varying');
  expect(await isUnique('products', 'upc_code')).toBe(true);
  expect(await isUnique('products', 'source_id')).toBe(false);
  expect(await columnType('users', 'password_hash')).toBe('character varying');
  expect(await columnType('products', 'deleted_at')).toBe(
    'timestamp with time zone',
  );
  expect(await isNullable('products', 'deleted_at')).toBe(true);
});
