'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { readSession, type UserRole } from '@/lib/session';
import { useSession } from '@/lib/use-session';

interface AuthGateProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
}

export function AuthGate({ children, requiredRole }: AuthGateProps) {
  const session = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session === undefined) {
      return;
    }

    const current = readSession();
    if (!current) {
      router.replace('/login');
      return;
    }

    if (requiredRole && current.role !== requiredRole) {
      router.replace('/products');
    }
  }, [session, requiredRole, router]);

  if (session === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm text-slate-500">Verificando sesión…</p>
      </div>
    );
  }

  if (!session || (requiredRole && session.role !== requiredRole)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm text-slate-500">Redirigiendo…</p>
      </div>
    );
  }

  return <>{children}</>;
}
