'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductTable } from '@/components/product-table';
import { ApiError, api } from '@/lib/api';
import {
  acknowledgeCatalogFlashStorage,
  clearCatalogFlash,
  DELETE_PRODUCT_CONFIRM_MESSAGE,
  type ProductResponse,
} from '@/lib/catalog';
import { useCatalogFlash } from '@/lib/use-catalog-flash';
import { useSession } from '@/lib/use-session';

type ProductsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; products: ProductResponse[] };

function formatCountSubtitle(count: number): string {
  return `${count} ${count === 1 ? 'producto activo' : 'productos activos'} en el catálogo.`;
}

export default function ProductsPage() {
  const session = useSession();
  const flash = useCatalogFlash();
  const [state, setState] = useState<ProductsState>({ status: 'loading' });
  const [reloadCount, setReloadCount] = useState(0);
  const [deletingIds, setDeletingIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isAdmin = session?.role === 'admin';
  const sessionUsername = session?.username ?? null;
  const flashId = flash?.id ?? null;

  useEffect(() => {
    if (flashId !== null) {
      acknowledgeCatalogFlashStorage();
    }
  }, [flashId]);

  useEffect(() => {
    if (!sessionUsername) {
      return;
    }

    let cancelled = false;

    api<ProductResponse[]>('/products')
      .then((products) => {
        if (!cancelled) {
          setState({ status: 'ready', products });
        }
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        if (error instanceof ApiError) {
          if (error.status === 401) {
            return;
          }
          setState({ status: 'error', message: error.message });
          return;
        }
        setState({
          status: 'error',
          message:
            'No se pudo cargar el listado de productos. Intenta nuevamente.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [sessionUsername, reloadCount]);

  function handleRetry() {
    setState({ status: 'loading' });
    setReloadCount((count) => count + 1);
  }

  async function handleDeleteProduct(product: ProductResponse) {
    if (!isAdmin || deletingIds.has(product.id)) {
      return;
    }

    setDeleteError(null);

    if (!window.confirm(DELETE_PRODUCT_CONFIRM_MESSAGE)) {
      return;
    }

    setDeletingIds((current) => {
      const next = new Set(current);
      next.add(product.id);
      return next;
    });

    try {
      await api<void>(`/products/${product.id}`, { method: 'DELETE' });
      setState((current) => {
        if (current.status !== 'ready') {
          return current;
        }
        return {
          status: 'ready',
          products: current.products.filter((item) => item.id !== product.id),
        };
      });
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          return;
        }
        setDeleteError(error.message);
      } else {
        setDeleteError(
          'No se pudo eliminar el producto. Intenta nuevamente.',
        );
      }
    } finally {
      setDeletingIds((current) => {
        if (!current.has(product.id)) {
          return current;
        }
        const next = new Set(current);
        next.delete(product.id);
        return next;
      });
    }
  }

  function renderContent() {
    switch (state.status) {
      case 'loading':
        return (
          <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
            <p className="text-sm text-slate-500">Cargando productos…</p>
          </div>
        );
      case 'error':
        return (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800 sm:flex-row sm:items-center"
          >
            <div>
              <p className="font-medium">Error al cargar el catálogo</p>
              <p className="mt-0.5 text-red-700">{state.message}</p>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex shrink-0 items-center rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        );
      case 'ready':
        return (
          <ProductTable
            products={state.products}
            isAdmin={isAdmin}
            deletingIds={deletingIds}
            onDeleteProduct={
              isAdmin
                ? (product) => {
                    void handleDeleteProduct(product);
                  }
                : undefined
            }
          />
        );
      default: {
        const exhaustive: never = state;
        return exhaustive;
      }
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Catálogo de productos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {state.status === 'ready'
              ? formatCountSubtitle(state.products.length)
              : 'Consulta de productos identificados por código UPC.'}
          </p>
        </div>

        {isAdmin && (
          <Link
            href="/products/new"
            className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Nuevo
          </Link>
        )}
      </div>

      {flash && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <p className="font-medium">{flash.message}</p>
          <button
            type="button"
            onClick={() => clearCatalogFlash()}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {deleteError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <p className="font-medium">{deleteError}</p>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {renderContent()}
    </section>
  );
}
