import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './category.entity.js';
import {
  type CategoryResponse,
  type SubcategoryResponse,
  toCategoryResponse,
  toSubcategoryResponse,
} from './dto/category.response.js';

export type { CategoryResponse, SubcategoryResponse };

const CATEGORY_NOT_FOUND_BODY = { message: 'La categoría no existe' } as const;

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  async findAll(): Promise<CategoryResponse[]> {
    const categories = await this.categoryRepository.find({
      order: { code: 'ASC' },
    });
    return categories.map(toCategoryResponse);
  }

  async findByCategory(categoryCode: string): Promise<SubcategoryResponse[]> {
    const normalizedCode = categoryCode.trim().toUpperCase();
    if (!normalizedCode) {
      throw new NotFoundException(CATEGORY_NOT_FOUND_BODY);
    }

    const category = await this.categoryRepository
      .createQueryBuilder('category')
      .leftJoinAndSelect('category.subcategories', 'subcategory')
      .where('category.code = :code', { code: normalizedCode })
      .orderBy('subcategory.code', 'ASC')
      .getOne();

    if (!category) {
      throw new NotFoundException(CATEGORY_NOT_FOUND_BODY);
    }

    return category.subcategories.map((subcategory) =>
      toSubcategoryResponse(subcategory, category.code),
    );
  }
}
