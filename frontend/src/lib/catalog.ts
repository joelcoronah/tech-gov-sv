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

export interface CatalogFlash {
  id: number;
  message: string;
}

export const EMPTY_DESCRIPTION_LABEL = 'Sin descripción';
export const PRODUCT_NOT_FOUND_MESSAGE = 'El producto no existe';
export const PRODUCT_SAVED_MESSAGE = 'Producto guardado';
export const DELETE_PRODUCT_CONFIRM_MESSAGE = '¿Eliminar este producto?';

const CATALOG_FLASH_KEY = 'catalogFlash';

type FlashListener = () => void;

const flashListeners = new Set<FlashListener>();
let flashSequence = 0;
let hasHydratedFlash = false;
let currentFlash: CatalogFlash | null = null;

function notifyFlashListeners(): void {
  for (const listener of flashListeners) {
    listener();
  }
}

function readStoredFlash(): string | null {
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

function removeStoredFlash(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(CATALOG_FLASH_KEY);
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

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
  const normalized = message.trim();
  if (normalized.length === 0) {
    clearCatalogFlash();
    return;
  }

  hasHydratedFlash = true;
  currentFlash = { id: ++flashSequence, message: normalized };

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(CATALOG_FLASH_KEY, normalized);
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }

  notifyFlashListeners();
}

export function getCatalogFlashSnapshot(): CatalogFlash | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (!hasHydratedFlash) {
    hasHydratedFlash = true;
    const stored = readStoredFlash();
    currentFlash = stored ? { id: ++flashSequence, message: stored } : null;
  }
  return currentFlash;
}

export function getServerCatalogFlashSnapshot(): null {
  return null;
}

export function acknowledgeCatalogFlashStorage(): void {
  removeStoredFlash();
}

export function clearCatalogFlash(): void {
  hasHydratedFlash = true;
  removeStoredFlash();
  if (currentFlash === null) {
    return;
  }
  currentFlash = null;
  notifyFlashListeners();
}

export function subscribeCatalogFlash(listener: FlashListener): () => void {
  flashListeners.add(listener);
  return () => {
    flashListeners.delete(listener);
  };
}
