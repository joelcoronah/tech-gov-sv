'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ApiError, api } from '@/lib/api';
import {
  EMPTY_DESCRIPTION_LABEL,
  formatProductDescription,
  type ProductResponse,
} from '@/lib/catalog';
import { useSession } from '@/lib/use-session';

const PRODUCT_NOT_FOUND_MESSAGE = 'El producto no existe';

type DetailState =
  | { status: 'loading' }
  | { status: 'not-found'; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; product: ProductResponse };

function DetailLoadingCard() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
      <p className="text-sm text-slate-500">Cargando producto…</p>
    </div>
  );
}

function ProductDetailView({ id }: { id: string }) {
  const session = useSession();
  const [state, setState] = useState<DetailState>(() =>
    id.trim().length === 0
      ? { status: 'not-found', message: PRODUCT_NOT_FOUND_MESSAGE }
      : { status: 'loading' },
  );
  const [reloadCount, setReloadCount] = useState(0);

  const sessionUsername = session?.username ?? null;

  useEffect(() => {
    const trimmedId = id.trim();
    if (!sessionUsername || trimmedId.length === 0) {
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
          if (error.status === 404) {
            const message =
              error.message === 'Recurso no encontrado'
                ? PRODUCT_NOT_FOUND_MESSAGE
                : error.message;
            setState({ status: 'not-found', message });
            return;
          }
          if (error.status === 400) {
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
  }, [id, sessionUsername, reloadCount]);

  function handleRetry() {
    setState({ status: 'loading' });
    setReloadCount((count) => count + 1);
  }

  switch (state.status) {
    case 'loading':
      return <DetailLoadingCard />;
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
    case 'ready': {
      const { product } = state;
      const description = formatProductDescription(product.upcDescription);

      return (
        <div className="space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                UPC {product.upcCode}
              </span>
              <span className="inline-flex items-center rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-600">
                #{product.id}
              </span>
            </div>
            <h1
              className={
                description.isEmpty
                  ? 'mt-2 text-2xl font-semibold tracking-tight italic text-slate-500'
                  : 'mt-2 text-2xl font-semibold tracking-tight text-slate-900'
              }
            >
              {description.isEmpty ? EMPTY_DESCRIPTION_LABEL : description.text}
            </h1>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50/60 px-6 py-3">
              <h2 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Ficha del producto
              </h2>
            </div>

            <dl className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0">
              <div className="border-b border-slate-100 px-6 py-4 sm:col-span-2">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Descripción
                </dt>
                <dd
                  className={
                    description.isEmpty
                      ? 'mt-1 text-sm italic text-slate-500'
                      : 'mt-1 text-sm font-medium text-slate-900'
                  }
                >
                  {description.isEmpty
                    ? EMPTY_DESCRIPTION_LABEL
                    : description.text}
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4 sm:border-r">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  UPC
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium text-slate-900">
                  {product.upcCode}
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  ID
                </dt>
                <dd className="mt-1 font-mono text-sm text-slate-900">
                  {product.id}
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4 sm:border-r">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Categoría
                </dt>
                <dd className="mt-1">
                  <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                    {product.categoryCode}
                  </span>
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Subcategoría
                </dt>
                <dd className="mt-1 font-mono text-sm text-slate-900">
                  {product.subCategoryCode}
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4 sm:border-r">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Alta
                </dt>
                <dd className="mt-1">
                  <time
                    dateTime={product.dateAdded}
                    className="font-mono text-sm text-slate-800"
                  >
                    {product.dateAdded}
                  </time>
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Modificación
                </dt>
                <dd className="mt-1">
                  <time
                    dateTime={product.updatedDate}
                    className="font-mono text-sm text-slate-800"
                  >
                    {product.updatedDate}
                  </time>
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4 sm:border-r">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Creado por
                </dt>
                <dd className="mt-1 font-mono text-sm text-slate-900">
                  {product.addedBy}
                </dd>
              </div>

              <div className="border-b border-slate-100 px-6 py-4">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Modificado por
                </dt>
                <dd className="mt-1 font-mono text-sm text-slate-900">
                  {product.modifiedBy}
                </dd>
              </div>

              <div className="px-6 py-4 sm:col-span-2">
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  ID origen
                </dt>
                <dd className="mt-1 font-mono text-sm text-slate-900">
                  {product.sourceId ?? '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      );
    }
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

function ProductDetailRoute() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  return <ProductDetailView key={id} id={id} />;
}

export default function ProductDetailPage() {
  return (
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

      <Suspense fallback={<DetailLoadingCard />}>
        <ProductDetailRoute />
      </Suspense>
    </section>
  );
}
