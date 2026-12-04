import type { Category } from '../category.entity.js';
import type { Subcategory } from '../subcategory.entity.js';

export interface CategoryResponse {
  code: string;
  name: string;
}

export interface SubcategoryResponse {
  code: string;
  name: string;
  categoryCode: string;
}

export function toCategoryResponse(category: Category): CategoryResponse {
  return {
    code: category.code,
    name: category.name,
  };
}

export function toSubcategoryResponse(
  subcategory: Subcategory,
  categoryCode: string = subcategory.category.code,
): SubcategoryResponse {
  return {
    code: subcategory.code,
    name: subcategory.name,
    categoryCode,
  };
}
