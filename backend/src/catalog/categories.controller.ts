import { Controller, Get, Inject, Param } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import type {
  CategoryResponse,
  SubcategoryResponse,
} from './dto/category.response.js';

@Controller('categories')
export class CategoriesController {
  constructor(
    @Inject(CategoriesService)
    private readonly categoriesService: CategoriesService,
  ) {}

  @Get()
  async findAll(): Promise<CategoryResponse[]> {
    return this.categoriesService.findAll();
  }

  @Get(':categoryCode/subcategories')
  async findSubcategories(
    @Param('categoryCode') categoryCode: string,
  ): Promise<SubcategoryResponse[]> {
    return this.categoriesService.findByCategory(categoryCode);
  }
}
