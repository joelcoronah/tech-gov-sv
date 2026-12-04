'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { readSession } from '@/lib/session';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const session = readSession();
    router.replace(session ? '/products' : '/login');
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <p className="text-sm text-slate-500">Verificando sesión…</p>
    </div>
  );
}
