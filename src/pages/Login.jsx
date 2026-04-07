import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import {
  authUrl,
  setTenantSlug,
  notifyAuthUserUpdated,
  fetchAuthJSON,
  getAccessToken,
} from '../lib/apiClient';
import { persistBrandingFromAuthUser } from '../lib/branding.js';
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

const SLATE = '#4D6483';

/** Right panel: solid slate; S-curve boundary (nudged right again, small step). */
const DESKTOP_BLUE_D =
  'M 55 0 C 68 75 54 75 58 115 C 68 165 48 225 58 200 L 100 200 L 100 0 Z';

/** Bottom panel; wave nudged right on small screens. */
const MOBILE_BLUE_D =
  'M 14 100 L 100 100 L 100 50 C 93 44 76 56 61 50 C 52 44 32 56 14 50 Z';

export default function Login() {
  const [step, setStep] = useState('email'); // 'email' | 'password'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [modalCurrentPassword, setModalCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showModalCurrentPw, setShowModalCurrentPw] = useState(false);
  const [showModalNewPw, setShowModalNewPw] = useState(false);
  const [showModalConfirmPw, setShowModalConfirmPw] = useState(false);
  const [pwChangeLoading, setPwChangeLoading] = useState(false);
  const navigate = useNavigate();
  const emailInputRef = useRef(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const raw = localStorage.getItem('dos_user');
      if (!raw) return;
      const u = JSON.parse(raw);
      if (u?.mustChangePassword) {
        setEmail(String(u.email || '').trim());
        setStep('password');
        setMustChangePassword(true);
        setModalCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      }
    } catch {
      /* ignore */
    }
  }, []);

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
      if (!data?.accessToken || !data?.refreshToken) {
        setError('Sign-in didn’t quite land—please try again.');
        return;
      }

      localStorage.setItem('dos_access_token', data.accessToken);
      localStorage.setItem('dos_refresh_token', data.refreshToken);
      if (data.user) {
        localStorage.setItem('dos_user', JSON.stringify(data.user));
        persistBrandingFromAuthUser(data.user);
        if (data.user.companySlug) {
          setTenantSlug(data.user.companySlug);
        }
        notifyAuthUserUpdated();
      }

      if (data.user?.mustChangePassword) {
        setModalCurrentPassword(password);
        setMustChangePassword(true);
        setNewPassword('');
        setConfirmNewPassword('');
        return;
      }

      navigate('/', { replace: true });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const msg =
        raw === 'Failed to fetch' || raw.includes('NetworkError')
          ? 'We couldn’t reach your workspace—check your connection, then try again.'
          : raw || 'Login failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleForcedPasswordChange(e) {
    e.preventDefault();
    setError('');
    if (!modalCurrentPassword) {
      setError('Enter your current password (the temporary one from your admin).');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setPwChangeLoading(true);
    try {
      const json = await fetchAuthJSON(authUrl('/auth/change-password'), {
        method: 'POST',
        body: JSON.stringify({ currentPassword: modalCurrentPassword, newPassword }),
      });
      const d = json?.data;
      if (d?.accessToken) localStorage.setItem('dos_access_token', d.accessToken);
      if (d?.refreshToken) localStorage.setItem('dos_refresh_token', d.refreshToken);
      if (d?.user) {
        localStorage.setItem('dos_user', JSON.stringify(d.user));
        persistBrandingFromAuthUser(d.user);
        notifyAuthUserUpdated();
      }
      setMustChangePassword(false);
      setModalCurrentPassword('');
      setPassword('');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setPwChangeLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#eefaf6] via-[#E0F7F1] to-[#d4f0ea]">
      <LogoActionOverlay open={loading || pwChangeLoading} message={pwChangeLoading ? 'Updating password…' : 'Signing in…'} />

      {mustChangePassword && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pw-change-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#dce2ee] bg-white p-6 shadow-xl">
            <h2 id="pw-change-title" className="text-base font-bold text-[#1a1f2e]">
              Set a new password
            </h2>
            <p className="text-[13px] text-[#64748b] mt-1.5 leading-relaxed">
              Your admin shared a temporary password. Enter it below and choose a new one before continuing.
            </p>
            {error && <p className="text-xs text-red-600 mt-3">{error}</p>}
            <form onSubmit={handleForcedPasswordChange} className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-[#64748b] mb-1">Current password</label>
                <div className="relative">
                  <input
                    type={showModalCurrentPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={modalCurrentPassword}
                    onChange={(e) => setModalCurrentPassword(e.target.value)}
                    className={`${inputClass} pr-11`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#1a1f2e]"
                    aria-label={showModalCurrentPw ? 'Hide password' : 'Show password'}
                    aria-pressed={showModalCurrentPw}
                  >
                    {showModalCurrentPw ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748b] mb-1">New password</label>
                <div className="relative">
                  <input
                    type={showModalNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={`${inputClass} pr-11`}
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#1a1f2e]"
                    aria-label={showModalNewPw ? 'Hide password' : 'Show password'}
                    aria-pressed={showModalNewPw}
                  >
                    {showModalNewPw ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748b] mb-1">Confirm new password</label>
                <div className="relative">
                  <input
                    type={showModalConfirmPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className={`${inputClass} pr-11`}
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalConfirmPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#1a1f2e]"
                    aria-label={showModalConfirmPw ? 'Hide password' : 'Show password'}
                    aria-pressed={showModalConfirmPw}
                  >
                    {showModalConfirmPw ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                  </button>
                </div>
              </div>
              <button type="submit" className={btnPrimaryClass} disabled={pwChangeLoading}>
                Continue
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Solid slate only — mint comes from page bg; curve is a clean edge (gradients caused a white haze). */}
      <svg
        className="pointer-events-none absolute inset-0 z-0 h-full w-full lg:hidden"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden
      >
        <g transform="translate(2.5 0)">
          <path
            d={MOBILE_BLUE_D}
            fill={SLATE}
            stroke="none"
            shapeRendering="geometricPrecision"
          />
        </g>
      </svg>
      <svg
        className="pointer-events-none absolute inset-0 z-0 hidden h-full w-full lg:block"
        viewBox="0 0 100 200"
        preserveAspectRatio="none"
        aria-hidden
      >
        <g transform="translate(2.5 0)">
          <path
            d={DESKTOP_BLUE_D}
            fill={SLATE}
            stroke="none"
            shapeRendering="geometricPrecision"
          />
        </g>
      </svg>

      <div className="relative z-[1] flex min-h-screen flex-col lg:flex-row">
        {/* Left: hero — mint column */}
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col items-center justify-center px-4 pt-8 pb-6 lg:w-1/2 lg:max-w-none lg:flex-none lg:px-6 lg:py-10 lg:pb-12">
          <img
            src={HERO_SRC}
            alt=""
            className="h-auto w-full max-w-3xl object-contain drop-shadow-lg max-h-[min(62vh,480px)] lg:max-h-[min(78vh,700px)] lg:max-w-4xl"
          />
        </div>

        {/* Right: card — sits on blue column */}
        <div className="relative z-[1] flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-10 pt-2 lg:w-1/2 lg:flex-none lg:translate-x-20 lg:items-center lg:justify-center lg:px-8 lg:pb-12 lg:pt-12">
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
                    placeholder="you@company.com"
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
                  {loading ? 'Signing in…' : 'Sign in'}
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
