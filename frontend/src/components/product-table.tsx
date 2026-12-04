'use client';

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  EMPTY_DESCRIPTION_LABEL,
  formatProductDescription,
  type ProductResponse,
} from '@/lib/catalog';

interface ProductTableProps {
  products: ProductResponse[];
}

function formatProductCount(count: number): string {
  return `${count} ${count === 1 ? 'producto' : 'productos'}`;
}

export function ProductTable({ products }: ProductTableProps) {
  const searchInputId = useId();
  const [query, setQuery] = useState('');

  const trimmedQuery = query.trim();

  const filteredProducts = useMemo(() => {
    if (trimmedQuery.length === 0) {
      return products;
    }

    const needle = trimmedQuery.toLowerCase();
    return products.filter((product) => {
      const { text } = formatProductDescription(product.upcDescription);
      return (
        text.toLowerCase().includes(needle) ||
        product.upcCode.toLowerCase().includes(needle) ||
        product.categoryCode.toLowerCase().includes(needle) ||
        product.subCategoryCode.toLowerCase().includes(needle)
      );
    });
  }, [products, trimmedQuery]);

  if (products.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
        <p className="text-sm font-medium text-slate-900">
          No hay productos registrados
        </p>
        <p className="mt-1 text-sm text-slate-600">
          El catálogo aún no contiene productos activos para mostrar.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <label htmlFor={searchInputId} className="sr-only">
            Filtrar productos por descripción, UPC, categoría o subcategoría
          </label>
          <input
            id={searchInputId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por descripción, UPC o categoría…"
            className="block w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <p className="text-xs font-medium text-slate-600">
            {trimmedQuery.length > 0
              ? `Mostrando ${filteredProducts.length} de ${formatProductCount(products.length)}`
              : formatProductCount(products.length)}
          </p>
          {trimmedQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs font-medium text-slate-700 underline underline-offset-2 transition-colors hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            Sin coincidencias para «{trimmedQuery}»
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Intenta buscar con otro código UPC, descripción o código de
            categoría.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-4 inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 cursor-pointer"
          >
            Mostrar todos los productos
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Descripción
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  UPC
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Categoría
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Subcategoría
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Alta
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Modificación
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredProducts.map((product) => {
                const description = formatProductDescription(
                  product.upcDescription,
                );
                return (
                  <tr
                    key={product.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3 align-middle">
                      <Link
                        href={`/products/${product.id}`}
                        className={
                          description.isEmpty
                            ? 'inline-block italic text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900'
                            : 'inline-block font-medium text-slate-900 underline-offset-2 hover:text-slate-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900'
                        }
                      >
                        {description.isEmpty
                          ? EMPTY_DESCRIPTION_LABEL
                          : description.text}
                      </Link>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      <span className="font-mono text-xs text-slate-800">
                        {product.upcCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                        {product.categoryCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      <span className="font-mono text-xs text-slate-700">
                        {product.subCategoryCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      <time
                        dateTime={product.dateAdded}
                        className="font-mono text-xs text-slate-600"
                      >
                        {product.dateAdded}
                      </time>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap">
                      <time
                        dateTime={product.updatedDate}
                        className="font-mono text-xs text-slate-600"
                      >
                        {product.updatedDate}
                      </time>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
