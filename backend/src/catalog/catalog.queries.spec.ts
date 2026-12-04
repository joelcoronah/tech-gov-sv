import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth-user.js';
import { createValidationPipe } from '../common/configure-app.js';
import { CategoriesService } from './categories.service.js';
import type { Category } from './category.entity.js';
import {
  toCategoryResponse,
  toSubcategoryResponse,
} from './dto/category.response.js';
import { toProductResponse } from './dto/product.response.js';
import { UpsertProductDto } from './dto/upsert-product.dto.js';
import type { Product } from './product.entity.js';
import { ProductsService } from './products.service.js';
import type { Subcategory } from './subcategory.entity.js';

const ADMIN_USER: AuthUser = {
  userId: 1,
  username: 'admin@prueba.local',
  role: 'admin',
};

describe('Catalog response mappers', () => {
  it('mapea Product a ProductResponse con fechas UTC y sin deletedAt', () => {
    const category = {
      code: 'BEB',
      name: 'BEB',
      subcategories: [],
    } as Category;
    const subcategory = {
      code: 'BEB-ENE',
      name: 'BEB-ENE',
      category,
      products: [],
    } as Subcategory;
    const product = {
      id: 7,
      sourceId: '1',
      upcCode: '010433218194',
      upcDescription: 'Agua Mineral 1.5L',
      subcategory,
      dateAdded: new Date('2025-11-26T17:03:38.456Z'),
      updatedDate: new Date('2025-11-30T17:03:38.789Z'),
      addedBy: 'dhernandez',
      modifiedBy: 'kmartinez',
      deletedAt: null,
    } as Product;

    const dto = toProductResponse(product);

    expect(dto).toEqual({
      id: 7,
      sourceId: '1',
      upcCode: '010433218194',
      upcDescription: 'Agua Mineral 1.5L',
      categoryCode: 'BEB',
      subCategoryCode: 'BEB-ENE',
      dateAdded: '2025-11-26T17:03:38Z',
      updatedDate: '2025-11-30T17:03:38Z',
      addedBy: 'dhernandez',
      modifiedBy: 'kmartinez',
    });
    expect('deletedAt' in dto).toBe(false);
  });

  it('mapea Category y Subcategory a sus DTOs', () => {
    const category = {
      code: 'LAC',
      name: 'LAC',
      subcategories: [],
    } as Category;
    const subcategory = {
      code: 'LAC-LEC',
      name: 'LAC-LEC',
      category,
      products: [],
    } as Subcategory;

    expect(toCategoryResponse(category)).toEqual({
      code: 'LAC',
      name: 'LAC',
    });
    expect(toSubcategoryResponse(subcategory)).toEqual({
      code: 'LAC-LEC',
      name: 'LAC-LEC',
      categoryCode: 'LAC',
    });
  });
});

describe('UpsertProductDto validation', () => {
  const pipe = createValidationPipe();
  const metadata = {
    type: 'body' as const,
    metatype: UpsertProductDto,
    data: '',
  };

  it('normaliza campos, preserva ceros a la izquierda, defaultea descripcion y descarta extras', async () => {
    const transformed = (await pipe.transform(
      {
        upcCode: '  000000000099  ',
        categoryCode: '  beb  ',
        subCategoryCode: '  beb-agu  ',
        upcDescription: null,
        addedBy: 'intruso',
        token: 'fake-jwt',
      },
      metadata,
    )) as UpsertProductDto & Record<string, unknown>;

    expect(transformed).toBeInstanceOf(UpsertProductDto);
    expect(transformed.upcCode).toBe('000000000099');
    expect(transformed.categoryCode).toBe('BEB');
    expect(transformed.subCategoryCode).toBe('BEB-AGU');
    expect(transformed.upcDescription).toBe('');
    expect('addedBy' in transformed).toBe(false);
    expect('token' in transformed).toBe(false);
  });

  it('emite mensajes exactos al faltar campos obligatorios sin duplicar error de formato UPC', async () => {
    const error = await pipe
      .transform({ upcCode: '   ', categoryCode: '', subCategoryCode: null }, metadata)
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toEqual({
      message: 'Datos inválidos',
      errors: [
        { field: 'upcCode', message: 'El código UPC es obligatorio' },
        { field: 'categoryCode', message: 'La categoría es obligatoria' },
        { field: 'subCategoryCode', message: 'La subcategoría es obligatoria' },
      ],
    });
  });

  it('rechaza UPC numerico o fuera de 11-12 digitos con mensaje de formato', async () => {
    for (const badUpc of [12345678901, '1234567890', '1234567890123', 'abc12345678']) {
      const error = await pipe
        .transform(
          {
            upcCode: badUpc,
            categoryCode: 'BEB',
            subCategoryCode: 'BEB-AGU',
          },
          metadata,
        )
        .catch((err: unknown) => err);

      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toEqual({
        message: 'Datos inválidos',
        errors: [
          {
            field: 'upcCode',
            message: 'El código UPC debe tener 11 o 12 dígitos',
          },
        ],
      });
    }
  });
});

describe('ProductsService', () => {
  it('devuelve 404 sin consultar la base cuando el id esta fuera de rango int4', async () => {
    const createQueryBuilder = vi.fn();
    const productRepo = { createQueryBuilder } as unknown as Repository<Product>;
    const categoryRepo = {} as Repository<Category>;
    const subcategoryRepo = {} as Repository<Subcategory>;
    const service = new ProductsService(
      productRepo,
      categoryRepo,
      subcategoryRepo,
    );

    const dto = Object.assign(new UpsertProductDto(), {
      upcCode: '000000000099',
      upcDescription: '',
      categoryCode: 'BEB',
      subCategoryCode: 'BEB-AGU',
    });

    for (const invalidId of [0, -5, 2_147_483_648, 1.5]) {
      const findErr = await service
        .findOne(invalidId)
        .catch((err: unknown) => err);
      expect(findErr).toBeInstanceOf(NotFoundException);
      expect((findErr as NotFoundException).getResponse()).toEqual({
        message: 'El producto no existe',
      });

      const updateErr = await service
        .update(invalidId, dto, ADMIN_USER)
        .catch((err: unknown) => err);
      expect(updateErr).toBeInstanceOf(NotFoundException);
      expect((updateErr as NotFoundException).getResponse()).toEqual({
        message: 'El producto no existe',
      });

      const removeErr = await service
        .remove(invalidId, ADMIN_USER)
        .catch((err: unknown) => err);
      expect(removeErr).toBeInstanceOf(NotFoundException);
      expect((removeErr as NotFoundException).getResponse()).toEqual({
        message: 'El producto no existe',
      });
    }

    expect(createQueryBuilder).not.toHaveBeenCalled();
  });

  it('convierte QueryFailedError 23505 en ConflictException al crear (carrera de unicidad)', async () => {
    const category = {
      code: 'BEB',
      name: 'BEB',
      subcategories: [],
    } as Category;
    const subcategory = {
      code: 'BEB-AGU',
      name: 'BEB-AGU',
      category,
      products: [],
    } as Subcategory;

    const getOne = vi.fn().mockResolvedValue(null);
    const where = vi.fn().mockReturnValue({ getOne });
    const select = vi.fn().mockReturnValue({ where });
    const createQueryBuilder = vi.fn().mockReturnValue({ select });
    const pgUniqueError = new QueryFailedError(
      'INSERT INTO products ...',
      [],
      Object.assign(new Error('duplicate key value'), { code: '23505' }),
    );
    const productRepo = {
      createQueryBuilder,
      create: vi.fn((entity: Partial<Product>) => entity as Product),
      save: vi.fn().mockRejectedValue(pgUniqueError),
    } as unknown as Repository<Product>;
    const categoryRepo = {
      findOne: vi.fn().mockResolvedValue(category),
    } as unknown as Repository<Category>;
    const subcategoryRepo = {
      findOne: vi.fn().mockResolvedValue(subcategory),
    } as unknown as Repository<Subcategory>;

    const service = new ProductsService(
      productRepo,
      categoryRepo,
      subcategoryRepo,
    );

    const dto = Object.assign(new UpsertProductDto(), {
      upcCode: '000000000099',
      upcDescription: 'Agua',
      categoryCode: 'BEB',
      subCategoryCode: 'BEB-AGU',
    });

    const error = await service
      .create(dto, ADMIN_USER)
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toEqual({
      message: 'El código UPC ya existe',
    });
  });

  it('convierte QueryFailedError 23505 en ConflictException al actualizar (carrera de unicidad)', async () => {
    const category = {
      code: 'BEB',
      name: 'BEB',
      subcategories: [],
    } as Category;
    const subcategory = {
      code: 'BEB-AGU',
      name: 'BEB-AGU',
      category,
      products: [],
    } as Subcategory;
    const existingProduct = {
      id: 10,
      sourceId: null,
      upcCode: '000000000098',
      upcDescription: 'Original',
      subcategory,
      dateAdded: new Date('2025-01-01T00:00:00Z'),
      updatedDate: new Date('2025-01-01T00:00:00Z'),
      addedBy: 'admin@prueba.local',
      modifiedBy: 'admin@prueba.local',
      deletedAt: null,
    } as Product;

    const activeQb = {
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(existingProduct),
    };
    const conflictQb = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    };
    const createQueryBuilder = vi
      .fn()
      .mockReturnValueOnce(activeQb)
      .mockReturnValueOnce(conflictQb);

    const pgUniqueError = new QueryFailedError(
      'UPDATE products ...',
      [],
      Object.assign(new Error('duplicate key value'), { code: '23505' }),
    );
    const productRepo = {
      createQueryBuilder,
      save: vi.fn().mockRejectedValue(pgUniqueError),
    } as unknown as Repository<Product>;
    const categoryRepo = {
      findOne: vi.fn().mockResolvedValue(category),
    } as unknown as Repository<Category>;
    const subcategoryRepo = {
      findOne: vi.fn().mockResolvedValue(subcategory),
    } as unknown as Repository<Subcategory>;

    const service = new ProductsService(
      productRepo,
      categoryRepo,
      subcategoryRepo,
    );

    const dto = Object.assign(new UpsertProductDto(), {
      upcCode: '000000000099',
      upcDescription: 'Actualizado',
      categoryCode: 'BEB',
      subCategoryCode: 'BEB-AGU',
    });

    const error = await service
      .update(10, dto, ADMIN_USER)
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toEqual({
      message: 'El código UPC ya existe',
    });
  });

  it('propaga QueryFailedError si el codigo de Postgres no es 23505', async () => {
    const category = {
      code: 'BEB',
      name: 'BEB',
      subcategories: [],
    } as Category;
    const subcategory = {
      code: 'BEB-AGU',
      name: 'BEB-AGU',
      category,
      products: [],
    } as Subcategory;

    const getOne = vi.fn().mockResolvedValue(null);
    const where = vi.fn().mockReturnValue({ getOne });
    const select = vi.fn().mockReturnValue({ where });
    const createQueryBuilder = vi.fn().mockReturnValue({ select });
    const pgOtherError = new QueryFailedError(
      'INSERT INTO products ...',
      [],
      Object.assign(new Error('check violation'), { code: '23514' }),
    );
    const productRepo = {
      createQueryBuilder,
      create: vi.fn((entity: Partial<Product>) => entity as Product),
      save: vi.fn().mockRejectedValue(pgOtherError),
    } as unknown as Repository<Product>;
    const categoryRepo = {
      findOne: vi.fn().mockResolvedValue(category),
    } as unknown as Repository<Category>;
    const subcategoryRepo = {
      findOne: vi.fn().mockResolvedValue(subcategory),
    } as unknown as Repository<Subcategory>;

    const service = new ProductsService(
      productRepo,
      categoryRepo,
      subcategoryRepo,
    );

    const dto = Object.assign(new UpsertProductDto(), {
      upcCode: '000000000099',
      upcDescription: 'Agua',
      categoryCode: 'BEB',
      subCategoryCode: 'BEB-AGU',
    });

    await expect(service.create(dto, ADMIN_USER)).rejects.toBe(pgOtherError);
  });
});

describe('CategoriesService', () => {
  it('rechaza codigo vacio o solo espacios con 404 sin consultar la base', async () => {
    const createQueryBuilder = vi.fn();
    const repo = { createQueryBuilder } as unknown as Repository<Category>;
    const service = new CategoriesService(repo);

    const error = await service
      .findByCategory('   ')
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toEqual({
      message: 'La categoría no existe',
    });
    expect(createQueryBuilder).not.toHaveBeenCalled();
  });

  it('normaliza el codigo y devuelve arreglo vacio si la categoria no tiene subcategorias', async () => {
    const getOne = vi.fn().mockResolvedValue({
      code: 'OTR',
      name: 'OTR',
      subcategories: [],
    });
    const orderBy = vi.fn().mockReturnValue({ getOne });
    const where = vi.fn().mockReturnValue({ orderBy });
    const leftJoinAndSelect = vi.fn().mockReturnValue({ where });
    const createQueryBuilder = vi.fn().mockReturnValue({ leftJoinAndSelect });
    const repo = { createQueryBuilder } as unknown as Repository<Category>;
    const service = new CategoriesService(repo);

    const result = await service.findByCategory('  otr  ');

    expect(where).toHaveBeenCalledWith('category.code = :code', {
      code: 'OTR',
    });
    expect(result).toEqual([]);
  });
});
