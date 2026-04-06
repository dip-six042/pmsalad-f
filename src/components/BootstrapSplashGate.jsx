import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, WifiOff, Clock, ShieldAlert } from 'lucide-react';
import { useBootstrapData } from '../data/useWorkspaceData';
import { clearSession } from '../lib/apiClient';
import {
  resolveBrandingForLoader,
  applyWorkspaceAccent,
  getWorkspaceBrandFromAuthUser,
} from '../lib/branding.js';
import BrandedLoaderLogo from './BrandedLoaderLogo.jsx';

/** Avoid a sub‑frame flash on fast networks */
const MIN_SPLASH_MS = 320;
/** Don’t block indefinitely — offer retry + sign-in again */
const BOOTSTRAP_TIMEOUT_MS = 25_000;

function bootstrapErrorContext(error) {
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed')
  ) {
    return {
      title: "Couldn't reach the server",
      hint: 'Check that the backend is running, your network is up, and VPN or firewall rules allow this connection.',
      Icon: WifiOff,
      iconClass: 'text-dos-warning bg-dos-warning/12 ring-dos-warning/25',
    };
  }
  if (
    lower.includes('401') ||
    lower.includes('unauthorized') ||
    lower.includes('session_expired') ||
    lower.includes('session expired')
  ) {
    return {
      title: 'Session expired',
      hint: 'Sign in again to refresh your workspace session.',
      Icon: ShieldAlert,
      iconClass: 'text-dos-accent bg-dos-accent/12 ring-dos-accent/25',
    };
  }
  if (lower.includes('403') || lower.includes('forbidden')) {
    return {
      title: 'Not authorized',
      hint: msg || 'You may not have access to this workspace.',
      Icon: ShieldAlert,
      iconClass: 'text-dos-muted bg-dos-surface2 ring-dos-border',
    };
  }
  return {
    title: 'Something went wrong',
    hint: msg || 'Could not load workspace data.',
    Icon: WifiOff,
    iconClass: 'text-dos-danger bg-dos-danger/12 ring-dos-danger/20',
  };
}

function LoadStatePanel({ variant, title, hint, detail, actions, Icon: IconProp, iconClass }) {
  const isSlow = variant === 'slow';
  const border = isSlow ? 'border-dos-warning/35' : 'border-dos-danger/35';
  const ring = isSlow ? 'ring-dos-warning/10' : 'ring-dos-danger/10';
  const Icon = IconProp || (isSlow ? Clock : WifiOff);
  const iconTint = iconClass
    || (isSlow ? 'text-dos-warning bg-dos-warning/12 ring-dos-warning/25' : 'text-dos-danger bg-dos-danger/12 ring-dos-danger/20');

  return (
    <div
      className={`w-full max-w-md rounded-2xl border ${border} bg-dos-surface shadow-[0_24px_64px_rgba(0,0,0,0.35)] ring-1 ${ring} ring-dos-accent/10 p-5 text-left transition-all duration-200 opacity-100 scale-100`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <div className="flex items-start gap-3">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-2 ${iconTint}`}>
          <Icon size={18} aria-hidden />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-sm font-bold text-dos-text leading-snug">{title}</h2>
          {hint && <p className="text-[11px] text-dos-muted mt-1.5 leading-relaxed">{hint}</p>}
          {detail && detail !== hint && (
            <p className="text-[10px] text-dos-muted/80 mt-2 font-mono break-words leading-relaxed">{detail}</p>
          )}
        </div>
      </div>
      <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">{actions}</div>
    </div>
  );
}

export default function BootstrapSplashGate({ children }) {
  const navigate = useNavigate();
  const { data, isSuccess, isPending, isFetching, isError, error, refetch } = useBootstrapData();
  const [minElapsed, setMinElapsed] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [slowTimerNonce, setSlowTimerNonce] = useState(0);

  const { logoSrc, brandTitle } = useMemo(() => {
    const fromApi = data?.org;
    const fromUser = getWorkspaceBrandFromAuthUser();
    const org =
      fromApi ||
      (fromUser
        ? {
            name: fromUser.name,
            logo_url: fromUser.logo_url,
            primary_color: fromUser.primary_color,
          }
        : undefined);
    return resolveBrandingForLoader({ org });
  }, [data?.org]);

  useEffect(() => {
    const fromApi = data?.org;
    const fromUser = getWorkspaceBrandFromAuthUser();
    const org =
      fromApi ||
      (fromUser
        ? {
            primary_color: fromUser.primary_color,
          }
        : undefined);
    applyWorkspaceAccent(org);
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

  const errMsg = error instanceof Error ? error.message : 'Could not load workspace data.';
  const errCtx = isError ? bootstrapErrorContext(error) : null;

  const actionButtons = (
    <>
      <button
        type="button"
        onClick={() => handleRetry()}
        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-dos-accent text-white text-xs font-semibold hover:bg-dos-accent/90 transition-colors"
      >
        Retry
      </button>
      <button
        type="button"
        onClick={handleSignInAgain}
        className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-dos-border text-xs font-semibold text-dos-text hover:bg-dos-surface2 transition-colors"
      >
        Sign in again
      </button>
    </>
  );

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/55 backdrop-blur-sm px-6 transition-opacity duration-200">
      <div className="flex flex-col items-center max-w-md w-full text-center">
        <BrandedLoaderLogo
          src={logoSrc}
          size={88}
          className="rounded-2xl shadow-lg shadow-black/20 mb-6 select-none object-contain bg-dos-surface2/50 ring-1 ring-dos-accent/10"
        />
        <p className="text-sm font-semibold text-dos-text tracking-tight mb-1">{brandTitle}</p>
        <p className="text-[11px] text-dos-muted mb-8">Loading your workspace …</p>

        {isError && errCtx ? (
          <>
            <LoadStatePanel
              variant="error"
              title={errCtx.title}
              hint={errCtx.hint}
              detail={errMsg}
              Icon={errCtx.Icon}
              iconClass={errCtx.iconClass}
              actions={actionButtons}
            />
            <div className="sr-only" aria-live="assertive">
              {errCtx.title}: {errMsg}
            </div>
          </>
        ) : slowLoad && (isPending || isFetching) ? (
          <LoadStatePanel
            variant="slow"
            title="Still working…"
            hint="This is taking longer than usual. Check your network or VPN, then try again."
            actions={actionButtons}
          />
        ) : (
          <Loader2 className="w-7 h-7 text-dos-accent animate-spin opacity-90" aria-hidden />
        )}
      </div>
    </div>
  );
}
