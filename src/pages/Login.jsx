import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { authUrl, setTenantSlug, notifyAuthUserUpdated } from '../lib/apiClient';
import LogoActionOverlay from '../components/LogoActionOverlay';

const HERO_SRC = `${import.meta.env.BASE_URL}Gemini_Generated_Image_9icr8n9icr8n9icr.png`;

function PmsaladMark({ className = '' }) {
  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#66BB99] text-lg font-bold text-white shadow-sm ${className}`}
      aria-hidden
    >
      P
    </div>
  );
}

function CardHeader() {
  return (
    <div className="mb-5 flex flex-col items-center gap-2 text-center">
      <PmsaladMark />
      <span className="text-lg font-bold tracking-tight text-[#1a1f2e] sm:text-xl">Pmsalad</span>
    </div>
  );
}

const inputClass =
  'w-full rounded-[12px] border border-[#dce2ee] bg-[#fafbfc] px-4 py-2.5 text-[15px] text-[#1a1f2e] placeholder:text-[#94a3b8] shadow-sm transition focus:border-[#66BB99] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#66BB99]/25';

const btnPrimaryClass =
  'w-full rounded-[12px] bg-[#4D6483] py-3 text-[15px] font-semibold text-white shadow-md shadow-[#4D6483]/20 transition hover:bg-[#3d546f] disabled:cursor-not-allowed disabled:opacity-50';

export default function Login() {
  const [step, setStep] = useState('email'); // 'email' | 'password'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    setShowPassword(false);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your work email.');
      setLoading(false);
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(authUrl('/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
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
          notifyAuthUserUpdated();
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
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#eefaf6] via-[#E0F7F1] to-[#d4f0ea]">
      <LogoActionOverlay open={loading} message="Signing in…" />

      {/* Slate curve — desktop: behind right column; mobile: soft corner accent */}
      <div
        className="pointer-events-none absolute -bottom-32 -right-24 h-72 w-72 rounded-full bg-[#4D6483]/25 blur-2xl lg:hidden"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-[8%] top-1/2 hidden h-[125%] w-[min(80vw,950px)] -translate-y-1/2 rounded-full bg-[#4D6483] lg:block"
        style={{ minHeight: '680px' }}
        aria-hidden
      />

      <div className="relative z-[1] flex min-h-screen flex-col lg:flex-row">
        {/* Left: hero art */}
        <div className="flex flex-1 flex-col items-center justify-center px-4 pt-8 pb-6 lg:max-w-[65%] lg:px-6 lg:py-10 lg:pb-12">
          <img
            src={HERO_SRC}
            alt=""
            className="h-auto w-full max-w-3xl object-contain drop-shadow-lg max-h-[min(62vh,480px)] lg:max-h-[min(78vh,700px)] lg:max-w-4xl"
          />
        </div>

        {/* Right: card */}
        <div className="flex flex-1 flex-col items-center justify-center px-5 pb-10 pt-2 lg:items-start lg:justify-center lg:pl-16 lg:pr-6 lg:pb-12 lg:pt-12 xl:pl-20 xl:translate-x-14 2xl:translate-x-40">
          <div className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#bfe5d2]/70 bg-[#e9f8f1]/55 px-6 pb-8 pt-7 shadow-[0_18px_48px_rgb(102_187_153/0.22)] backdrop-blur-xl ring-1 ring-[#e8f8f0]/90 sm:max-w-[520px] sm:px-8">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(145deg, rgb(236 252 245 / 0.66) 0%, rgb(209 242 227 / 0.36) 48%, rgb(186 232 209 / 0.16) 100%)',
              }}
              aria-hidden
            />
            <div className="pointer-events-none absolute -top-28 -right-16 h-56 w-56 rounded-full bg-[#f2fff9]/55 blur-3xl" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 -left-14 h-52 w-52 rounded-full bg-[#66BB99]/30 blur-3xl" aria-hidden />
            <div className="relative z-[1]">
            <CardHeader />

            {step === 'email' && (
              <form onSubmit={handleContinueEmail} className="space-y-4">
                {error && (
                  <div className="rounded-[12px] border border-red-200 bg-red-50 px-3 py-2.5 text-center text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="text-xs font-medium text-[#374151]">
                    Email
                  </label>
                  <input
                    ref={emailInputRef}
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="Email your address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <button type="submit" className={btnPrimaryClass}>
                  Continue
                </button>
              </form>
            )}

            {step === 'password' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-[12px] border border-red-200 bg-red-50 px-3 py-2.5 text-center text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="flex flex-col gap-2 text-center text-sm sm:text-left">
                  <p className="min-w-0 break-words text-[#374151]" title={email}>
                    <span className="text-[#64748b]">Signing in as </span>
                    <span className="font-medium">{email}</span>
                  </p>
                  <button
                    type="button"
                    onClick={handleBackToEmail}
                    className="text-xs font-medium text-[#4D6483] hover:text-[#3d546f] hover:underline sm:self-start"
                  >
                    Change email
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="text-xs font-medium text-[#374151]">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      minLength={8}
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputClass} pr-11`}
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#1a1f2e]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={loading} className={btnPrimaryClass}>
                  {loading ? 'Signing in…' : 'Dev Login'}
                </button>

                <p className="text-center">
                  <button
                    type="button"
                    className="text-sm text-[#4D6483] underline-offset-2 hover:underline"
                    onClick={() => {
                      /* placeholder until forgot-password route exists */
                    }}
                  >
                    Forgot your password?
                  </button>
                </p>
              </form>
            )}

            <p className="mt-6 border-t border-[#eef2f6] pt-5 text-center text-xs leading-relaxed text-[#64748b]">
              New company on Pmsalad?{' '}
              <Link to="/signup" className="font-semibold text-[#0F4F3C] hover:text-[#0A3D2E] hover:underline">
                Register your workspace
              </Link>
            </p>

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
