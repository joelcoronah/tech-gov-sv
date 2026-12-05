'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clearCatalogFlash } from '@/lib/catalog';
import { clearToken, type UserRole } from '@/lib/session';
import { useSession } from '@/lib/use-session';

function roleBadgeClasses(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'border-slate-900 bg-slate-900 text-white';
    case 'manager':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    default: {
      const exhaustive: never = role;
      return exhaustive;
    }
  }
}

export function NavBar() {
  const session = useSession();
  const router = useRouter();

  function handleLogout() {
    clearCatalogFlash();
    clearToken();
    router.replace('/login');
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/products"
          className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-slate-900 transition-colors hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
            UPC
          </span>
          <span>Catálogo de Productos</span>
        </Link>

        {session && (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="max-w-[160px] truncate text-slate-700 sm:max-w-none">
                {session.username}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${roleBadgeClasses(session.role)}`}
              >
                {session.role}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 cursor-pointer"
            >
              Cerrar sesión
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
