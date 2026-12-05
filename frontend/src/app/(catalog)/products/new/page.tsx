import Link from 'next/link';
import { AuthGate } from '@/components/auth-gate';
import { ProductForm } from '@/components/product-form';

export default function NewProductPage() {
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

        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Nuevo producto
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Registra un producto en el catálogo con su código UPC, categoría y
            subcategoría.
          </p>
        </div>

        <ProductForm mode="create" />
      </section>
    </AuthGate>
  );
}
