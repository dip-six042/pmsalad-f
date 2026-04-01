import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useBootstrapData } from '../data/useDummyData';
import { clearSession } from '../lib/apiClient';
import { resolveBrandingForLoader, applyWorkspaceAccent } from '../lib/branding.js';
import BrandedLoaderLogo from './BrandedLoaderLogo.jsx';

/** Avoid a sub‑frame flash on fast networks */
const MIN_SPLASH_MS = 320;
/** Don’t block indefinitely — offer retry + sign-in again */
const BOOTSTRAP_TIMEOUT_MS = 25_000;

export default function BootstrapSplashGate({ children }) {
  const navigate = useNavigate();
  const { data, isSuccess, isPending, isFetching, isError, error, refetch } = useBootstrapData();
  const [minElapsed, setMinElapsed] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [slowTimerNonce, setSlowTimerNonce] = useState(0);

  const { logoSrc, brandTitle } = useMemo(
    () => resolveBrandingForLoader({ org: data?.org }),
    [data?.org],
  );

  useEffect(() => {
    applyWorkspaceAccent(data?.org);
  }, [data?.org]);

  useEffect(() => {
    const id = window.setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (isSuccess || isError) {
      setSlowLoad(false);
      return undefined;
    }
    setSlowLoad(false);
    const id = window.setTimeout(() => setSlowLoad(true), BOOTSTRAP_TIMEOUT_MS);
    return () => window.clearTimeout(id);
  }, [isSuccess, isError, slowTimerNonce]);

  const showApp = isSuccess && !!data && minElapsed;

  const handleRetry = useCallback(() => {
    setSlowTimerNonce((n) => n + 1);
    refetch();
  }, [refetch]);

  const handleSignInAgain = useCallback(() => {
    clearSession();
    navigate('/login', { replace: true });
  }, [navigate]);

  if (showApp) return children;

  const errMsg =
    error instanceof Error ? error.message : 'Could not load workspace data.';

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-dos-bg px-6">
      <div className="flex flex-col items-center max-w-sm w-full text-center">
        <BrandedLoaderLogo
          src={logoSrc}
          size={88}
          className="rounded-2xl shadow-lg shadow-black/20 mb-6 select-none object-contain bg-dos-surface2/50"
        />
        <p className="text-sm font-semibold text-dos-text tracking-tight mb-1">{brandTitle}</p>
        <p className="text-[11px] text-dos-muted mb-8">Loading your workspace …</p>

        {isError ? (
          <div className="w-full space-y-3 rounded-xl border border-dos-danger/30 bg-dos-danger/5 px-4 py-3 text-left">
            <p className="text-xs text-dos-danger font-medium">Something went wrong</p>
            <p className="text-[11px] text-dos-muted leading-relaxed break-words">{errMsg}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleRetry()}
                className="text-xs font-medium px-3 py-2 rounded-lg bg-dos-accent text-white hover:bg-dos-accent/90 transition-colors"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleSignInAgain}
                className="text-xs font-medium px-3 py-2 rounded-lg border border-dos-border text-dos-text hover:border-dos-muted transition-colors"
              >
                Sign in again
              </button>
            </div>
          </div>
        ) : slowLoad && (isPending || isFetching) ? (
          <div className="w-full space-y-3 rounded-xl border border-dos-warning/35 bg-dos-warning/5 px-4 py-3 text-left">
            <p className="text-xs text-dos-warning font-medium">Still working…</p>
            <p className="text-[11px] text-dos-muted leading-relaxed">
              This is taking longer than usual. Check your network or VPN, then try again.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleRetry()}
                className="text-xs font-medium px-3 py-2 rounded-lg bg-dos-accent text-white hover:bg-dos-accent/90 transition-colors"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleSignInAgain}
                className="text-xs font-medium px-3 py-2 rounded-lg border border-dos-border text-dos-text hover:border-dos-muted transition-colors"
              >
                Sign in again
              </button>
            </div>
          </div>
        ) : (
          <Loader2 className="w-7 h-7 text-dos-accent animate-spin opacity-90" aria-hidden />
        )}
      </div>
    </div>
  );
}
