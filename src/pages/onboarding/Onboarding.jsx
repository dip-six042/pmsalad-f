import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { authUrl, fetchAuthJSON, authFetch, setTenantSlug, refreshSession } from '../../lib/apiClient';
import { API, BOOTSTRAP_QUERY_KEY } from '../../data/useWorkspaceData';
import { persistBrandingLocal, resetWorkspaceAccentToDefault } from '../../lib/branding';
import LogoActionOverlay from '../../components/LogoActionOverlay';

const STEPS = ['Company', 'Departments', 'Workspace color', 'Done'];
const HERO_SRC = `${import.meta.env.BASE_URL}Gemini_Generated_Image_9icr8n9icr8n9icr.png`;
const DEFAULT_WORKSPACE_COLOR = '#4D6483';

function normalizeHexColor(value) {
  const v = String(value || '').trim();
  return /^#([0-9a-fA-F]{6})$/.test(v) ? v.toUpperCase() : DEFAULT_WORKSPACE_COLOR;
}

function hexToRgb(hex) {
  const v = normalizeHexColor(hex).replace('#', '');
  const r = parseInt(v.slice(0, 2), 16);
  const g = parseInt(v.slice(2, 4), 16);
  const b = parseInt(v.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export default function Onboarding() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [workspaceName, setWorkspaceName] = useState('');
  const [slugHint, setSlugHint] = useState('');
  const [departments, setDepartments] = useState('Engineering\nProduct\nData');
  const [workspaceColor, setWorkspaceColor] = useState(DEFAULT_WORKSPACE_COLOR);
  const [createdSlug, setCreatedSlug] = useState('');
  const workspaceColorRgb = hexToRgb(workspaceColor);
  /** data URL for optional company logo (loaders + /api/org/branding) */
  const [companyLogoDataUrl, setCompanyLogoDataUrl] = useState(null);
  const [companyLogoFileName, setCompanyLogoFileName] = useState('');

  useEffect(() => {
    resetWorkspaceAccentToDefault();
  }, []);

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

  function onLogoFileChange(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 350_000) {
      setError('Logo must be under 350KB (PNG, JPG, WebP, or SVG).');
      setCompanyLogoFileName('');
      return;
    }
    setError('');
    setCompanyLogoFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => {
      setCompanyLogoDataUrl(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => setError('Could not read logo file.');
    reader.readAsDataURL(f);
  }

  async function submitWorkspace(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    if (!companyLogoDataUrl) {
      setError('Company logo is required to continue.');
      setLoading(false);
      return;
    }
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
      persistBrandingLocal({
        logoDataUrl: companyLogoDataUrl,
        displayName: workspaceName.trim(),
        accentColor: normalizeHexColor(workspaceColor),
      });
      try {
        await fetchAuthJSON(`${API}/org/branding`, {
          method: 'POST',
          body: JSON.stringify({
            logo_data_url: companyLogoDataUrl || null,
            display_name: workspaceName.trim(),
            primary_color: normalizeHexColor(workspaceColor),
          }),
        });
        await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      } catch {
        /* Local branding still applies for loaders */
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

  async function submitWorkspaceColor(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await fetchAuthJSON(`${API}/org/branding`, {
        method: 'POST',
        body: JSON.stringify({ primary_color: normalizeHexColor(workspaceColor) }),
      });
      persistBrandingLocal({ accentColor: normalizeHexColor(workspaceColor) });
      await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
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
  const canGoBack = step > 0;

  function handleBack() {
    setError('');
    if (canGoBack) {
      setStep((s) => Math.max(0, s - 1));
      return;
    }
    navigate('/login');
  }

  const onboardingBusyMsg = loading
    ? step === 0
      ? 'Creating workspace…'
      : step === 1
        ? 'Saving departments…'
        : step === 2
          ? 'Saving workspace color…'
          : 'Finishing setup…'
    : '';

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#eefaf6] via-[#E0F7F1] to-[#d4f0ea]">
      <LogoActionOverlay
        open={loading}
        message={onboardingBusyMsg}
        logoSrc={companyLogoDataUrl || undefined}
        brandTitle={workspaceName.trim() || undefined}
      />
      <div
        className="pointer-events-none absolute -bottom-32 -right-24 h-72 w-72 rounded-full bg-[#4D6483]/25 blur-2xl lg:hidden"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-[8%] top-1/2 hidden h-[125%] w-[min(88vw,970px)] -translate-y-1/2 rounded-full bg-[#4D6483] lg:block"
        style={{ minHeight: '680px' }}
        aria-hidden
      />

      <div className="relative z-[1] flex min-h-screen flex-col lg:flex-row">
        <div className="flex flex-1 flex-col items-center justify-center px-4 pt-8 pb-6 lg:max-w-[65%] lg:px-6 lg:py-10 lg:pb-12">
          <img
            src={HERO_SRC}
            alt=""
            className="h-auto w-full max-w-3xl object-contain drop-shadow-lg max-h-[min(62vh,480px)] lg:max-h-[min(78vh,700px)] lg:max-w-4xl"
          />
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-5 pb-10 pt-2 lg:items-start lg:justify-center lg:pl-16 lg:pr-6 lg:pb-12 lg:pt-12 xl:pl-20 xl:translate-x-14 2xl:translate-x-20">
          <div className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#bfe5d2]/70 bg-[#e9f8f1]/55 px-6 pb-8 pt-7 shadow-[0_18px_48px_rgb(102_187_153/0.22)] backdrop-blur-xl ring-1 ring-[#e8f8f0]/90 sm:max-w-[520px] sm:px-8 lg:max-h-[min(92vh,860px)] lg:overflow-y-auto">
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
            <div className="mb-3">
              <button
                type="button"
                onClick={handleBack}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-[#b8ddcd]/70 bg-white/55 px-3 py-1.5 text-xs font-medium text-[#0F4F3C] transition hover:bg-white/75 disabled:cursor-not-allowed disabled:opacity-60"
              >
                ← {canGoBack ? 'Back' : 'Back to sign in'}
              </button>
            </div>
            <div className="mb-5 text-center">
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-dos-accent">Pmsalad · Companies only</p>
              <h1 className="mt-1 text-2xl font-bold text-dos-text">Set up your company workspace</h1>
              <p className="mx-auto mt-2 max-w-md text-xs text-dos-muted">
                One workspace per organization. Configure teams and your workspace brand before entering the app.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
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
              <div>
                <label className="text-xs font-medium text-dos-text">Company logo (required)</label>
                <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dos-border bg-dos-surface2">
                    {companyLogoDataUrl ? (
                      <img src={companyLogoDataUrl} alt="" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <span className="px-2 text-center text-[9px] text-dos-muted">Preview</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="block w-full text-[11px] text-dos-text file:mr-2 file:rounded-lg file:border-0 file:bg-dos-accent/15 file:px-2 file:py-1 file:text-[10px] file:font-medium file:text-dos-accent"
                      onChange={onLogoFileChange}
                    />
                    {companyLogoDataUrl && (
                      <button
                        type="button"
                        className="text-[11px] text-dos-muted hover:text-dos-danger"
                        onClick={() => {
                          setCompanyLogoDataUrl(null);
                          setCompanyLogoFileName('');
                        }}
                      >
                        Remove logo
                      </button>
                    )}
                    {companyLogoFileName && (
                      <p className="text-[10px] text-dos-accent">
                        Selected: {companyLogoFileName}
                      </p>
                    )}
                    <p className="text-[10px] text-dos-muted leading-relaxed">
                      Required for workspace setup. PNG, JPG, WebP, or SVG - max 350KB.
                    </p>
                  </div>
                </div>
              </div>
              <button type="submit" disabled={loading || !companyLogoDataUrl} className="btn-primary w-full">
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
            <form onSubmit={submitWorkspaceColor} className="space-y-4">
              <p className="text-xs text-dos-muted">
                Choose a primary workspace color. This color becomes your default accent across the product UI.
              </p>
              <div
                className="rounded-2xl border border-dos-border p-5 shadow-[0_12px_40px_rgb(77_100_131/0.08),inset_0_1px_0_rgb(255_255_255/0.95)]"
                style={{
                  background:
                    `radial-gradient(circle at 20% 15%, rgb(${workspaceColorRgb} / 0.18), transparent 42%), ` +
                    `radial-gradient(circle at 80% 90%, rgb(${workspaceColorRgb} / 0.14), transparent 46%), ` +
                    'linear-gradient(to bottom, rgb(255 255 255 / 0.92), rgb(232 245 239 / 0.82))',
                }}
              >
                <label className="text-xs font-medium text-dos-text" htmlFor="workspace-accent-color">
                  Workspace accent color
                </label>

                <div className="mt-4 flex flex-col items-center">
                  <div className="relative h-24 w-24 shrink-0">
                    <div
                      className="absolute inset-0 rounded-full border-[5px] border-white/95 shadow-[inset_0_2px_12px_rgb(0_0_0/0.08),0_8px_24px_rgb(0_0_0/0.1)]"
                      style={{
                        backgroundColor: workspaceColor,
                        boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.45), 0 12px 32px ${workspaceColor}40`,
                      }}
                      aria-hidden
                    />
                    <input
                      id="workspace-accent-color"
                      type="color"
                      value={workspaceColor}
                      onChange={(e) => setWorkspaceColor(e.target.value)}
                      aria-label="Pick workspace accent color"
                      className="absolute inset-0 z-10 h-full w-full cursor-pointer rounded-full opacity-0"
                    />
                  </div>
                  <p className="mt-2 text-center text-[10px] text-dos-muted">
                    Tap the color circle to pick a new color
                  </p>
                </div>

                <div className="mt-4">
                  <input
                    type="text"
                    value={workspaceColor}
                    readOnly
                    className="input-field h-10 w-full bg-white text-center font-mono text-xs uppercase tracking-wide"
                    aria-label="Selected workspace accent hex color"
                  />
                </div>

                <p className="mt-2 text-center text-[10px] text-dos-muted">Quick picks</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {['#4D6483', '#3B82F6', '#0EA5A4', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setWorkspaceColor(c)}
                      className={`h-8 w-8 rounded-full border-2 shadow-sm transition-transform hover:scale-110 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 ${
                        workspaceColor.toLowerCase() === c.toLowerCase()
                          ? 'border-dos-text ring-2 ring-dos-accent2/40 ring-offset-2 ring-offset-white'
                          : 'border-white/90'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Use ${c} as workspace color`}
                    />
                  ))}
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? 'Saving…' : 'Continue'}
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
      </div>
    </div>
  );
}
