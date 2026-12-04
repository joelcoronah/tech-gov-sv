export default function ProductsPage() {
  return (
    <section className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Catálogo de productos
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Consulta y administración de productos identificados por código UPC.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-sm text-slate-600">
          Sesión activa. El listado completo de productos estará disponible en
          esta vista.
        </p>
      </div>
    </section>
  );
}
