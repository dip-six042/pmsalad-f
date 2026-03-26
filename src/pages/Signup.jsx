import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authUrl } from '../lib/apiClient';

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

export default function Signup() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [team, setTeam] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(authUrl('/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          fullName,
          roleTitle: roleTitle || undefined,
          team: team || undefined,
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
        }
      }

      navigate('/onboarding');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Signup failed';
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
                Register your company workspace
              </h1>
              <p className="mt-1 text-xs text-dos-muted">
                For teams and organizations only. You&apos;ll create the workspace next and invite colleagues.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {error}
                </div>
              )}
              <div className="space-y-1.5">
                <label htmlFor="name" className="text-xs font-medium text-dos-text">
                  Full name
                </label>
                <input
                  id="name"
                  required
                  placeholder="Jane Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input-field bg-white/70"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="email" className="text-xs font-medium text-dos-text">
                  Work email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="jane@yourcompany.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field bg-white/70"
                />
                <p className="mt-1 text-[10px] text-dos-muted">
                  Use your company email so teammates and invites stay on the right domain.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="text-xs font-medium text-dos-text">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Min. 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field bg-white/70"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="team" className="text-xs font-medium text-dos-text">
                  Department (optional)
                </label>
                <select
                  id="team"
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                  className="input-field bg-white/70"
                >
                  <option value="">Select department</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="roleTitle" className="text-xs font-medium text-dos-text">
                  Role title (optional)
                </label>
                <input
                  id="roleTitle"
                  placeholder="e.g. Fraud Project Lead"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  className="input-field bg-white/70"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full mt-2"
              >
                {loading ? 'Creating account…' : 'Continue'}
              </button>
            </form>

            <p className="mt-4 text-center text-[11px] text-dos-muted">
              Already part of a workspace?{' '}
              <Link to="/login" className="text-dos-accent font-medium hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
