'use client';

import { useSyncExternalStore } from 'react';
import {
  getCatalogFlashSnapshot,
  getServerCatalogFlashSnapshot,
  subscribeCatalogFlash,
  type CatalogFlash,
} from './catalog';

export function useCatalogFlash(): CatalogFlash | null {
  return useSyncExternalStore(
    subscribeCatalogFlash,
    getCatalogFlashSnapshot,
    getServerCatalogFlashSnapshot,
  );
}
