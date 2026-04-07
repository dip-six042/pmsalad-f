import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { authUrl, notifyAuthUserUpdated, setTenantSlug } from '../lib/apiClient';
import { persistBrandingFromAuthUser } from '../lib/branding.js';
import LogoActionOverlay from '../components/LogoActionOverlay';

const HERO_SRC = `${import.meta.env.BASE_URL}Gemini_Generated_Image_9icr8n9icr8n9icr.png`;

const DEPARTMENTS = [
  'Innovation',
  'Data Engineering',
  'Backend Engineering',
  'Risk & Compliance',
  'Fraud Operations',
  'Security',
  'Product',
  'Design',
  'Marketing',
  'Finance',
  'Legal',
  'HR',
  'Operations',
];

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

const DESKTOP_BLUE_D =
  'M 55 0 C 68 75 54 75 58 115 C 68 165 48 225 58 200 L 100 200 L 100 0 Z';

const MOBILE_BLUE_D =
  'M 14 100 L 100 100 L 100 50 C 93 44 76 56 61 50 C 52 44 32 56 14 50 Z';

const errorClass =
  'rounded-[12px] border border-red-200 bg-red-50 px-3 py-2.5 text-center text-xs text-red-700';

export default function Signup() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [team, setTeam] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const dept = team.trim();
    if (!dept) {
      setError('Please select a department.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(authUrl('/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          fullName,
          roleTitle: roleTitle || undefined,
          team: dept,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || 'Signup failed');
      }

      const { data } = json;
      if (data?.accessToken && data?.refreshToken) {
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
      }

      navigate('/onboarding', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Signup failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#eefaf6] via-[#E0F7F1] to-[#d4f0ea]">
      <LogoActionOverlay open={loading} message="Creating your account…" />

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

            <p className="-mt-1 mb-4 text-center text-xs leading-snug text-[#64748b]">
              Register your company workspace. For teams and organizations only — you&apos;ll create the workspace next
              and invite colleagues.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <div className={errorClass}>{error}</div>}

              <div className="space-y-1.5">
                <label htmlFor="signup-name" className="text-xs font-medium text-[#374151]">
                  Full name
                </label>
                <input
                  id="signup-name"
                  required
                  autoComplete="name"
                  placeholder="Jane Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-email" className="text-xs font-medium text-[#374151]">
                  Work email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="jane@yourcompany.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
                <p className="text-[11px] leading-snug text-[#64748b]">
                  Use your company email so teammates and invites stay on the right domain.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-password" className="text-xs font-medium text-[#374151]">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Min. 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pr-11`}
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

              <div className="space-y-1.5">
                <label htmlFor="signup-team" className="text-xs font-medium text-[#374151]">
                  Department
                </label>
                <select
                  id="signup-team"
                  required
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                  className={inputClass}
                >
                  <option value="" disabled>
                    Select department
                  </option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-role" className="text-xs font-medium text-[#374151]">
                  Role title (optional)
                </label>
                <input
                  id="signup-role"
                  placeholder="e.g. Fraud Project Lead"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  className={inputClass}
                />
              </div>

              <button type="submit" disabled={loading} className={btnPrimaryClass}>
                {loading ? 'Creating account…' : 'Continue'}
              </button>
            </form>

            <p className="mt-6 border-t border-[#eef2f6] pt-5 text-center text-xs leading-relaxed text-[#64748b]">
              Already part of a workspace?{' '}
              <Link to="/login" className="font-semibold text-[#0F4F3C] hover:text-[#0A3D2E] hover:underline">
                Sign in
              </Link>
            </p>

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
