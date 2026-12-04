import { toUtcIso } from '../../common/utc-iso.js';
import type { Product } from '../product.entity.js';

export interface ProductResponse {
  id: number;
  sourceId: string | null;
  upcCode: string;
  upcDescription: string;
  categoryCode: string;
  subCategoryCode: string;
  dateAdded: string;
  updatedDate: string;
  addedBy: string;
  modifiedBy: string;
}

export function toProductResponse(product: Product): ProductResponse {
  return {
    id: product.id,
    sourceId: product.sourceId,
    upcCode: product.upcCode,
    upcDescription: product.upcDescription,
    categoryCode: product.subcategory.category.code,
    subCategoryCode: product.subcategory.code,
    dateAdded: toUtcIso(product.dateAdded),
    updatedDate: toUtcIso(product.updatedDate),
    addedBy: product.addedBy,
    modifiedBy: product.modifiedBy,
  };
}
