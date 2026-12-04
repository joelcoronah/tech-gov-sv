'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, login, type ApiFieldError } from '@/lib/api';
import { readSession } from '@/lib/session';
import { useSession } from '@/lib/use-session';

export default function LoginPage() {
  const router = useRouter();
  const session = useSession();

  const usernameId = useId();
  const passwordId = useId();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ApiFieldError[]>([]);

  useEffect(() => {
    if (session === undefined) {
      return;
    }
    if (readSession()) {
      router.replace('/products');
    }
  }, [session, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setFieldErrors([]);
    setSubmitting(true);

    try {
      await login(username.trim(), password);
      setUsername('');
      setPassword('');
      setSubmitting(false);
      router.replace('/products');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
        setFieldErrors(error.errors ?? []);
      } else {
        setErrorMessage(
          'No se pudo conectar con el servidor. Intenta nuevamente.',
        );
      }
      setSubmitting(false);
    }
  }

  if (session === undefined || session !== null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm text-slate-500">Verificando sesión…</p>
      </div>
    );
  }

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 space-y-2">
          <div className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
            UPC
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Catálogo de Productos
          </h1>
          <p className="text-sm text-slate-600">
            Inicia sesión con tu cuenta institucional para continuar.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <p className="font-medium">{errorMessage}</p>
              {fieldErrors.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-red-700">
                  {fieldErrors.map((item, index) => (
                    <li key={`${item.field}-${index}`}>{item.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={usernameId}
              className="block text-sm font-medium text-slate-800"
            >
              Usuario
            </label>
            <input
              id={usernameId}
              name="username"
              type="text"
              inputMode="email"
              autoComplete="username"
              required
              disabled={submitting}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="usuario@prueba.local"
              className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={passwordId}
              className="block text-sm font-medium text-slate-800"
            >
              Contraseña
            </label>
            <input
              id={passwordId}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={submitting}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:bg-slate-400 cursor-pointer"
          >
            {submitting ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
