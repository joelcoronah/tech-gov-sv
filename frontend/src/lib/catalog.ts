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
export const PRODUCT_NOT_FOUND_MESSAGE = 'El producto no existe';
export const PRODUCT_SAVED_MESSAGE = 'Producto guardado';
export const DELETE_PRODUCT_CONFIRM_MESSAGE = '¿Eliminar este producto?';

const CATALOG_FLASH_KEY = 'catalogFlash';

export function formatProductDescription(description: string): {
  text: string;
  isEmpty: boolean;
} {
  if (description.trim().length === 0) {
    return { text: EMPTY_DESCRIPTION_LABEL, isEmpty: true };
  }
  return { text: description, isEmpty: false };
}

export function setCatalogFlash(message: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(CATALOG_FLASH_KEY, message);
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

export function readCatalogFlash(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const value = window.sessionStorage.getItem(CATALOG_FLASH_KEY);
    if (!value || value.trim().length === 0) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function clearCatalogFlash(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(CATALOG_FLASH_KEY);
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}
