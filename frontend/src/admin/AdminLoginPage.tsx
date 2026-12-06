import { Lock, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { loginAdmin, setAdminToken } from '../services/api';
import type { AdminUser } from '../types/hero';

interface AdminLoginPageProps {
  onSuccess: (admin: AdminUser) => void;
}

export function AdminLoginPage({ onSuccess }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { token, admin } = await loginAdmin(email.trim(), password);
      setAdminToken(token);
      onSuccess(admin);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 py-12 text-neutral-100">
      <div className="w-full max-w-md border border-neutral-800 bg-neutral-900/70 p-8 shadow-2xl backdrop-blur-md">
        <div className="mb-8 text-center">
          <p className="text-[11px] uppercase tracking-[0.3em] text-neutral-400">
            Atelier Maison
          </p>
          <h1 className="mt-2 font-editorial text-3xl font-normal tracking-wide text-white">
            Admin Portal
          </h1>
          <p className="mt-1.5 text-xs text-neutral-400">
            Sign in to manage hero collections and storefront media
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="admin-email"
              className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.18em] text-neutral-300"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@atelier-maison.com"
                className="w-full border border-neutral-700 bg-neutral-950 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-neutral-600 focus:border-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.18em] text-neutral-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full border border-neutral-700 bg-neutral-950 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-neutral-600 focus:border-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-white py-3 text-xs font-semibold uppercase tracking-[0.22em] text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 border-t border-neutral-800 pt-5 text-center">
          <a
            href="/"
            className="text-xs text-neutral-400 underline-offset-4 hover:text-white hover:underline"
          >
            ← Return to Public Storefront
          </a>
        </div>
      </div>
    </div>
  );
}
