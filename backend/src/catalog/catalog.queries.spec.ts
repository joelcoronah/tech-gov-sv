import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { CategoriesService } from './categories.service.js';
import type { Category } from './category.entity.js';
import {
  toCategoryResponse,
  toSubcategoryResponse,
} from './dto/category.response.js';
import { toProductResponse } from './dto/product.response.js';
import type { Product } from './product.entity.js';
import { ProductsService } from './products.service.js';
import type { Subcategory } from './subcategory.entity.js';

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

describe('ProductsService', () => {
  it('devuelve 404 sin consultar la base cuando el id esta fuera de rango int4', async () => {
    const createQueryBuilder = vi.fn();
    const repo = { createQueryBuilder } as unknown as Repository<Product>;
    const service = new ProductsService(repo);

    for (const invalidId of [0, -5, 2_147_483_648, 1.5]) {
      const error = await service
        .findOne(invalidId)
        .catch((err: unknown) => err);
      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as NotFoundException).getResponse()).toEqual({
        message: 'El producto no existe',
      });
    }

    expect(createQueryBuilder).not.toHaveBeenCalled();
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
