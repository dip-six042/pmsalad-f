import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { authUrl, setTenantSlug, notifyAuthUserUpdated } from '../lib/apiClient';
import { persistBrandingFromAuthUser } from '../lib/branding.js';
import LogoActionOverlay from '../components/LogoActionOverlay';

export default function AcceptInvite() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(authUrl('/auth/accept-invite'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, fullName }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed');
      const { data } = json;
      if (data?.accessToken) localStorage.setItem('dos_access_token', data.accessToken);
      if (data?.refreshToken) localStorage.setItem('dos_refresh_token', data.refreshToken);
      if (data?.companySlug) setTenantSlug(data.companySlug);
      if (data?.user) {
        localStorage.setItem('dos_user', JSON.stringify(data.user));
        persistBrandingFromAuthUser(data.user);
        notifyAuthUserUpdated();
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-dos-bg px-4">
        <p className="text-sm text-dos-muted">Missing invite token. Check your email link.</p>
        <Link to="/login" className="ml-2 text-dos-accent">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-gradient-to-b from-pink-50 via-white to-pink-100 px-4 py-10">
      <LogoActionOverlay open={loading} message="Joining your workspace…" />
      <div className="mx-auto w-full max-w-md rounded-2xl border border-dos-border bg-white/90 p-6 shadow-lg">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-dos-accent">Pmsalad · Companies only</p>
        <h1 className="mt-1 text-lg font-bold text-dos-text">Join your company workspace</h1>
        <p className="mt-1 text-xs text-dos-muted">You were invited to an organization on Pmsalad. Set your password and how you&apos;ll appear to teammates.</p>
        {error && <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</div>}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="text-xs font-medium">Full name</label>
            <input required className="input-field mt-1 bg-white" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="invite-password" className="text-xs font-medium">Password (min 8 characters)</label>
            <div className="relative mt-1">
              <input
                id="invite-password"
                required
                type={showPassword ? 'text' : 'password'}
                minLength={8}
                autoComplete="new-password"
                className="input-field bg-white pr-10 w-full"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-dos-muted hover:bg-black/5 hover:text-dos-text"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
              </button>
            </div>
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Joining…' : 'Join workspace'}</button>
        </form>
        <p className="mt-4 text-center text-[11px] text-dos-muted">
          <Link to="/login" className="text-dos-accent">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
