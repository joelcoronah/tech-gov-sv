import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository, SelectQueryBuilder } from 'typeorm';
import type { AuthUser } from '../auth/auth-user.js';
import { Category } from './category.entity.js';
import {
  type ProductResponse,
  toProductResponse,
} from './dto/product.response.js';
import type { UpsertProductDto } from './dto/upsert-product.dto.js';
import { Product } from './product.entity.js';
import { Subcategory } from './subcategory.entity.js';

const PG_INT4_MAX = 2_147_483_647;
const PG_UNIQUE_VIOLATION = '23505';
const PRODUCT_NOT_FOUND_BODY = { message: 'El producto no existe' } as const;
const UPC_CONFLICT_BODY = { message: 'El código UPC ya existe' } as const;

function isValidInt4Id(id: number): boolean {
  return Number.isInteger(id) && id >= 1 && id <= PG_INT4_MAX;
}

function isPgUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: unknown } | undefined;
  return driverError?.code === PG_UNIQUE_VIOLATION;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(Subcategory)
    private readonly subcategoryRepository: Repository<Subcategory>,
  ) {}

  async findAll(): Promise<ProductResponse[]> {
    const products = await this.createActiveProductQuery()
      .orderBy('product.id', 'ASC')
      .getMany();
    return products.map(toProductResponse);
  }

  async findOne(id: number): Promise<ProductResponse> {
    if (!isValidInt4Id(id)) {
      throw new NotFoundException(PRODUCT_NOT_FOUND_BODY);
    }

    const product = await this.createActiveProductQuery()
      .andWhere('product.id = :id', { id })
      .getOne();

    if (!product) {
      throw new NotFoundException(PRODUCT_NOT_FOUND_BODY);
    }

    return toProductResponse(product);
  }

  async create(
    dto: UpsertProductDto,
    user: AuthUser,
  ): Promise<ProductResponse> {
    const subcategory = await this.resolveCategoryAndSubcategory(
      dto.categoryCode,
      dto.subCategoryCode,
    );

    const existing = await this.productRepository
      .createQueryBuilder('product')
      .select('product.id')
      .where('product.upcCode = :upcCode', { upcCode: dto.upcCode })
      .getOne();

    if (existing) {
      throw new ConflictException(UPC_CONFLICT_BODY);
    }

    const now = new Date();
    const product = this.productRepository.create({
      sourceId: null,
      upcCode: dto.upcCode,
      upcDescription: dto.upcDescription,
      subcategory,
      dateAdded: now,
      updatedDate: now,
      addedBy: user.username,
      modifiedBy: user.username,
      deletedAt: null,
    });

    const saved = await this.saveWithConflictCheck(product);
    saved.subcategory = subcategory;
    return toProductResponse(saved);
  }

  async update(
    id: number,
    dto: UpsertProductDto,
    user: AuthUser,
  ): Promise<ProductResponse> {
    if (!isValidInt4Id(id)) {
      throw new NotFoundException(PRODUCT_NOT_FOUND_BODY);
    }

    const product = await this.createActiveProductQuery()
      .andWhere('product.id = :id', { id })
      .getOne();

    if (!product) {
      throw new NotFoundException(PRODUCT_NOT_FOUND_BODY);
    }

    const subcategory = await this.resolveCategoryAndSubcategory(
      dto.categoryCode,
      dto.subCategoryCode,
    );

    const existing = await this.productRepository
      .createQueryBuilder('product')
      .select('product.id')
      .where('product.upcCode = :upcCode', { upcCode: dto.upcCode })
      .andWhere('product.id <> :id', { id })
      .getOne();

    if (existing) {
      throw new ConflictException(UPC_CONFLICT_BODY);
    }

    product.upcCode = dto.upcCode;
    product.upcDescription = dto.upcDescription;
    product.subcategory = subcategory;
    product.updatedDate = new Date();
    product.modifiedBy = user.username;

    const saved = await this.saveWithConflictCheck(product);
    saved.subcategory = subcategory;
    return toProductResponse(saved);
  }

  async remove(id: number, user: AuthUser): Promise<void> {
    if (!isValidInt4Id(id)) {
      throw new NotFoundException(PRODUCT_NOT_FOUND_BODY);
    }

    const now = new Date();
    const result = await this.productRepository
      .createQueryBuilder()
      .update(Product)
      .set({
        deletedAt: now,
        updatedDate: now,
        modifiedBy: user.username,
      })
      .where('id = :id AND deleted_at IS NULL', { id })
      .execute();

    if (!result.affected) {
      throw new NotFoundException(PRODUCT_NOT_FOUND_BODY);
    }
  }

  private async resolveCategoryAndSubcategory(
    categoryCode: string,
    subCategoryCode: string,
  ): Promise<Subcategory> {
    const category = await this.categoryRepository.findOne({
      where: { code: categoryCode },
    });

    if (!category) {
      throw new BadRequestException({
        message: 'Datos inválidos',
        errors: [
          {
            field: 'categoryCode',
            message: 'La categoría no existe',
          },
        ],
      });
    }

    const subcategory = await this.subcategoryRepository.findOne({
      where: { code: subCategoryCode },
      relations: { category: true },
    });

    if (
      !subcategory ||
      subcategory.category.code !== category.code ||
      !subcategory.code.startsWith(`${category.code}-`)
    ) {
      throw new BadRequestException({
        message: 'Datos inválidos',
        errors: [
          {
            field: 'subCategoryCode',
            message: 'La subcategoría no pertenece a la categoría indicada',
          },
        ],
      });
    }

    return subcategory;
  }

  private async saveWithConflictCheck(product: Product): Promise<Product> {
    try {
      return await this.productRepository.save(product);
    } catch (error: unknown) {
      if (isPgUniqueViolation(error)) {
        throw new ConflictException(UPC_CONFLICT_BODY);
      }
      throw error;
    }
  }

  private createActiveProductQuery(): SelectQueryBuilder<Product> {
    return this.productRepository
      .createQueryBuilder('product')
      .innerJoinAndSelect('product.subcategory', 'subcategory')
      .innerJoinAndSelect('subcategory.category', 'category')
      .where('product.deletedAt IS NULL');
  }
}
