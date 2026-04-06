import React from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { resolveBrandingForLoader, DEFAULT_LOGO_SRC } from '../lib/branding.js';
import { useBootstrapData } from '../data/useWorkspaceData';
import BrandedLoaderLogo from './BrandedLoaderLogo';

/** @deprecated use DEFAULT_LOGO_SRC from `lib/branding` */
export const LOGO_SRC = DEFAULT_LOGO_SRC;

/**
 * Full-screen branded loader for long-running actions (not initial bootstrap).
 * Renders via portal so it stacks above modals when z-index is high enough.
 */
export default function LogoActionOverlay({
  open,
  message,
  org,
  logoSrc: logoSrcOverride,
  brandTitle: brandTitleOverride,
  zClass = 'z-[200]',
}) {
  const { data } = useBootstrapData();
  const mergedOrg = org ?? data?.org;

  if (!open || typeof document === 'undefined') return null;

  const { logoSrc, brandTitle } = resolveBrandingForLoader({
    org: mergedOrg,
    logoSrcOverride,
    brandTitleOverride,
  });

  return createPortal(
    <div
      className={`fixed inset-0 ${zClass} flex flex-col items-center justify-center bg-dos-bg/95 backdrop-blur-[2px] px-6`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex flex-col items-center max-w-sm w-full text-center pointer-events-none">
        <BrandedLoaderLogo
          src={logoSrc}
          size={80}
          className="rounded-2xl shadow-lg shadow-black/20 mb-5 select-none object-contain bg-dos-surface2/50"
        />
        <p className="text-sm font-semibold text-dos-text tracking-tight mb-1">{brandTitle}</p>
        {message ? (
          <p className="text-[11px] text-dos-muted mb-6">{message}</p>
        ) : (
          <p className="text-[11px] text-dos-muted mb-6">Please wait…</p>
        )}
        <Loader2 className="w-7 h-7 text-dos-accent animate-spin opacity-90" aria-hidden />
      </div>
    </div>,
    document.body,
  );
}
