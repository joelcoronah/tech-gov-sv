import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import {
  type ProductResponse,
  toProductResponse,
} from './dto/product.response.js';
import { Product } from './product.entity.js';

const PG_INT4_MAX = 2_147_483_647;
const PRODUCT_NOT_FOUND_BODY = { message: 'El producto no existe' } as const;

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  async findAll(): Promise<ProductResponse[]> {
    const products = await this.createActiveProductQuery()
      .orderBy('product.id', 'ASC')
      .getMany();
    return products.map(toProductResponse);
  }

  async findOne(id: number): Promise<ProductResponse> {
    if (!Number.isInteger(id) || id < 1 || id > PG_INT4_MAX) {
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

  private createActiveProductQuery(): SelectQueryBuilder<Product> {
    return this.productRepository
      .createQueryBuilder('product')
      .innerJoinAndSelect('product.subcategory', 'subcategory')
      .innerJoinAndSelect('subcategory.category', 'category')
      .where('product.deletedAt IS NULL');
  }
}
