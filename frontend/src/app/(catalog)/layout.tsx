import { AuthGate } from '@/components/auth-gate';
import { NavBar } from '@/components/nav-bar';

export default function CatalogLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col bg-slate-50">
        <NavBar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
      </div>
    </AuthGate>
  );
}
