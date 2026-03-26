import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authUrl, fetchAuthJSON, authFetch, setTenantSlug, refreshSession } from '../../lib/apiClient';

const STEPS = ['Company', 'Departments', 'Invite colleagues', 'Done'];

export default function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [workspaceName, setWorkspaceName] = useState('');
  const [slugHint, setSlugHint] = useState('');
  const [departments, setDepartments] = useState('Engineering\nProduct\nData');
  const [inviteEmails, setInviteEmails] = useState('');
  const [createdSlug, setCreatedSlug] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch(authUrl('/onboarding/status'));
        const text = await res.text();
        let json;
        try {
          json = text ? JSON.parse(text) : {};
        } catch {
          return;
        }
        if (cancelled) return;
        const d = json?.data;
        if (d?.onboardingCompletedAt || (d?.onboardingStep ?? 0) >= 4) {
          navigate('/', { replace: true });
          return;
        }
        if (d?.hasWorkspace && d.slug) {
          setCreatedSlug(d.slug);
          setTenantSlug(d.slug);
          setStep(Math.min(3, d.onboardingStep || 1));
        }
      } catch {
        /* ignore */
      }
    })();
    return () => { cancelled = true; };
  }, [navigate]);

  async function submitWorkspace(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const json = await fetchAuthJSON(authUrl('/onboarding/workspace'), {
        method: 'POST',
        body: JSON.stringify({
          name: workspaceName.trim(),
          slug: slugHint.trim() || undefined,
        }),
      });
      const slug = json?.data?.company?.slug;
      if (slug) {
        setCreatedSlug(slug);
        setTenantSlug(slug);
      }
      // New JWT must include companyId or /onboarding/departments will 404 (tenant resolution).
      try {
        await refreshSession();
      } catch (refreshErr) {
        setError(
          refreshErr instanceof Error
            ? `${refreshErr.message} — try signing out and back in.`
            : 'Could not refresh session. Try signing out and back in.'
        );
        return;
      }
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  async function submitDepartments(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const names = departments.split('\n').map((s) => s.trim()).filter(Boolean);
      await fetchAuthJSON(authUrl('/onboarding/departments'), {
        method: 'POST',
        body: JSON.stringify({ names }),
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  async function submitInvites(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await fetchAuthJSON(authUrl('/onboarding/invites'), {
        method: 'POST',
        body: JSON.stringify({ emails: inviteEmails }),
      });
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  async function finish() {
    setLoading(true);
    setError('');
    try {
      await fetchAuthJSON(authUrl('/onboarding/complete'), {
        method: 'POST',
      });
      try {
        await refreshSession();
      } catch {
        /* still allow navigation; /api/data may work via JWT from login */
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setLoading(false);
    }
  }

  const devUrl = createdSlug ? `http://${createdSlug}.lvh.me:5173` : '';

  return (
    <div className="relative flex min-h-screen flex-col bg-gradient-to-b from-pink-50 via-white to-pink-100 px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-purple-300/25 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-80 w-80 rounded-full bg-pink-300/25 blur-3xl" />
      </div>

      <div className="relative mx-auto w-full max-w-lg">
        <div className="mb-8 text-center">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-dos-accent uppercase">Pmsalad · Companies only</p>
          <h1 className="mt-1 text-2xl font-bold text-dos-text">Set up your company workspace</h1>
          <p className="mt-2 text-xs text-dos-muted max-w-md mx-auto">
            One workspace per organization. Everyone you invite joins this company&apos;s data — no mixed personal accounts.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {STEPS.map((label, i) => (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-medium ${
                  i === step ? 'bg-dos-accent text-white' : i < step ? 'bg-emerald-100 text-emerald-800' : 'bg-white/70 text-dos-muted'
                }`}
              >
                {i + 1}. {label}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-dos-border bg-white/90 p-6 shadow-lg shadow-purple-300/30 backdrop-blur-sm">
          {error && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
              {error}
            </div>
          )}

          {step === 0 && (
            <form onSubmit={submitWorkspace} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-dos-text">Company / workspace name</label>
                <input
                  required
                  className="input-field mt-1 bg-white"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Acme Corp"
                />
                <p className="mt-1 text-[10px] text-dos-muted">Shown to your team as the organization name.</p>
              </div>
              <div>
                <label className="text-xs font-medium text-dos-text">URL slug (optional)</label>
                <input
                  className="input-field mt-1 bg-white"
                  value={slugHint}
                  onChange={(e) => setSlugHint(e.target.value)}
                  placeholder="acme"
                />
                <p className="mt-1 text-[10px] text-dos-muted">
                  Used as <code className="rounded bg-dos-panel px-1">{slugHint || 'your-slug'}.lvh.me</code> in local dev.
                </p>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? 'Saving…' : 'Continue'}
              </button>
            </form>
          )}

          {step === 1 && (
            <form onSubmit={submitDepartments} className="space-y-4">
              <p className="text-xs text-dos-muted">
                Structure your org for reporting and ownership. One department per line — you can edit later.
              </p>
              <textarea
                className="input-field min-h-[160px] bg-white font-mono text-xs"
                value={departments}
                onChange={(e) => setDepartments(e.target.value)}
              />
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? 'Saving…' : 'Continue'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={submitInvites} className="space-y-4">
              <p className="text-xs text-dos-muted">
                Invite colleagues with their work emails (comma-separated). They&apos;ll join this company workspace. Email delivery requires Resend on the server.
              </p>
              <textarea
                className="input-field min-h-[100px] bg-white text-xs"
                value={inviteEmails}
                onChange={(e) => setInviteEmails(e.target.value)}
                placeholder="alex@company.com, sam@company.com"
              />
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? 'Sending…' : 'Continue'}
              </button>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl">✓</div>
              <h2 className="text-lg font-semibold text-dos-text">Your company workspace is ready</h2>
              <p className="text-xs text-dos-muted">
                {devUrl && (
                  <>
                    Share this URL with your team:{' '}
                    <a href={devUrl} className="text-dos-accent underline">{devUrl}</a>
                    {' '}— use the same host for API calls in tenant dev (see README).
                  </>
                )}
              </p>
              <button type="button" onClick={finish} disabled={loading} className="btn-primary w-full">
                {loading ? 'Finishing…' : 'Enter workspace'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
