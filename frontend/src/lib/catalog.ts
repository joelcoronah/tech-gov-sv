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

export interface CategoryResponse {
  code: string;
  name: string;
}

export interface SubcategoryResponse {
  code: string;
  name: string;
  categoryCode: string;
}

export const EMPTY_DESCRIPTION_LABEL = 'Sin descripción';

export function formatProductDescription(description: string): {
  text: string;
  isEmpty: boolean;
} {
  if (description.trim().length === 0) {
    return { text: EMPTY_DESCRIPTION_LABEL, isEmpty: true };
  }
  return { text: description, isEmpty: false };
}
