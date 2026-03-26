import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authUrl, setTenantSlug } from '../lib/apiClient';

export default function Login() {
  const [step, setStep] = useState('email'); // 'email' | 'password'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const emailInputRef = useRef(null);

  function handleContinueEmail(e) {
    e.preventDefault();
    setError('');
    const el = emailInputRef.current;
    if (el && !el.checkValidity()) {
      el.reportValidity();
      return;
    }
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter your work email.');
      return;
    }
    setEmail(trimmed);
    setStep('password');
  }

  function handleBackToEmail() {
    setStep('email');
    setPassword('');
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(authUrl('/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || 'Invalid credentials');
      }

      const { data } = json;
      if (data?.accessToken && data?.refreshToken) {
        localStorage.setItem('dos_access_token', data.accessToken);
        localStorage.setItem('dos_refresh_token', data.refreshToken);
        if (data.user) {
          localStorage.setItem('dos_user', JSON.stringify(data.user));
          if (data.user.companySlug) {
            setTenantSlug(data.user.companySlug);
          }
        }
      }

      const completed = data?.user?.onboardingCompletedAt;
      if (!completed) {
        navigate('/onboarding');
      } else {
        navigate('/');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-gradient-to-b from-pink-50 via-white to-pink-100 px-4 overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-purple-300/25 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-80 w-80 rounded-full bg-pink-300/25 blur-3xl" />
        <div className="absolute inset-x-10 top-24 h-40 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.9),_transparent_60%)] opacity-70" />
        <div className="absolute inset-x-0 bottom-28 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />
      </div>

      <div className="relative flex flex-1 items-center justify-center">
        <div className="w-full max-w-md">
          <div className="bg-white/80 border border-dos-border shadow-lg shadow-purple-300/40 rounded-2xl px-6 py-8 backdrop-blur-sm">
            <div className="text-center mb-6">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-dos-accent text-white shadow-md shadow-dos-accent/40">
                <span className="text-lg font-bold">P</span>
              </div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-dos-accent uppercase">
                Pmsalad
              </p>
              <h1 className="mt-2 text-xl font-bold tracking-tight text-dos-text">
                {step === 'email' ? 'Sign in to your organization' : 'Enter your password'}
              </h1>
              <p className="mt-1 text-xs text-dos-muted">
                {step === 'email'
                  ? 'Use your work email to access your company workspace. Not for individual consumer use.'
                  : 'Sign in with your email and password.'}
              </p>
            </div>

            {step === 'email' && (
              <form onSubmit={handleContinueEmail} className="space-y-4">
                {error && (
                  <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                    {error}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-medium text-dos-text">
                    Work email
                  </label>
                  <input
                    ref={emailInputRef}
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="input-field bg-white/70"
                  />
                </div>

                <button type="submit" className="btn-primary w-full mt-2">
                  Continue
                </button>
              </form>
            )}

            {step === 'password' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                    {error}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-dos-text truncate" title={email}>
                    <span className="text-dos-muted">Signing in as </span>
                    <span className="font-medium">{email}</span>
                  </p>
                  <button
                    type="button"
                    onClick={handleBackToEmail}
                    className="shrink-0 text-[11px] font-medium text-dos-accent hover:underline"
                  >
                    Change email
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="text-xs font-medium text-dos-text">
                    Password
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field bg-white/70"
                    autoFocus
                  />
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
                  {loading ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}

            <p className="mt-4 text-center text-[11px] text-dos-muted">
              New company on Pmsalad?{' '}
              <Link to="/signup" className="text-dos-accent font-medium hover:underline">
                Register your workspace
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
