'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AuthGate } from '@/components/auth-gate';
import { ProductForm } from '@/components/product-form';
import { ApiError, api } from '@/lib/api';
import {
  clearCatalogFlash,
  PRODUCT_NOT_FOUND_MESSAGE,
  type ProductResponse,
} from '@/lib/catalog';

type EditLoadState =
  | { status: 'loading' }
  | { status: 'not-found'; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; product: ProductResponse };

function EditLoadingCard() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
      <p className="text-sm text-slate-500">Cargando producto…</p>
    </div>
  );
}

function EditProductView({ id }: { id: string }) {
  const [state, setState] = useState<EditLoadState>(() =>
    id.trim().length === 0
      ? { status: 'not-found', message: PRODUCT_NOT_FOUND_MESSAGE }
      : { status: 'loading' },
  );
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    const trimmedId = id.trim();
    if (trimmedId.length === 0) {
      return;
    }

    let cancelled = false;

    api<ProductResponse>(`/products/${encodeURIComponent(trimmedId)}`)
      .then((product) => {
        if (!cancelled) {
          setState({ status: 'ready', product });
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
          if (error.status === 404 || error.status === 400) {
            setState({
              status: 'not-found',
              message: PRODUCT_NOT_FOUND_MESSAGE,
            });
            return;
          }
          setState({ status: 'error', message: error.message });
          return;
        }
        setState({
          status: 'error',
          message: 'No se pudo cargar el producto. Intenta nuevamente.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [id, reloadCount]);

  function handleRetry() {
    setState({ status: 'loading' });
    setReloadCount((count) => count + 1);
  }

  switch (state.status) {
    case 'loading':
      return <EditLoadingCard />;
    case 'not-found':
      return (
        <div
          role="alert"
          className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center shadow-xs"
        >
          <p className="text-base font-semibold text-slate-900">
            {state.message}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            El identificador solicitado no corresponde a ningún producto activo
            del catálogo.
          </p>
          <div className="mt-5">
            <Link
              href="/products"
              className="inline-flex items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Volver al catálogo
            </Link>
          </div>
        </div>
      );
    case 'error':
      return (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800 sm:flex-row sm:items-center"
        >
          <div>
            <p className="font-medium">Error al cargar el producto</p>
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
        <div className="space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                UPC {state.product.upcCode}
              </span>
              <span className="inline-flex items-center rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-600">
                #{state.product.id}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Editar producto
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Actualiza el código UPC, la descripción o la clasificación del
              producto.
            </p>
          </div>

          <ProductForm
            key={`${state.product.id}:${state.product.updatedDate}`}
            mode="edit"
            initialProduct={state.product}
          />
        </div>
      );
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

function EditProductRoute() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  return <EditProductView key={id} id={id} />;
}

export default function EditProductPage() {
  useEffect(() => {
    clearCatalogFlash();
  }, []);

  return (
    <AuthGate requiredRole="admin">
      <section className="space-y-6">
        <div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span aria-hidden="true">←</span>
            <span>Volver al catálogo</span>
          </Link>
        </div>

        <Suspense fallback={<EditLoadingCard />}>
          <EditProductRoute />
        </Suspense>
      </section>
    </AuthGate>
  );
}
