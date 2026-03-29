/** Client-side branding (company logo + name) for loaders before/without full bootstrap. */

const KEY_LOGO = 'dos_branding_logo_data_url';
const KEY_NAME = 'dos_branding_display_name';

export const DEFAULT_LOGO_SRC = `${import.meta.env.BASE_URL}company-logo.svg`;
export const DEFAULT_BRAND_TITLE = 'PMsalad';

export function getStoredBranding() {
  if (typeof localStorage === 'undefined') return { logoDataUrl: null, displayName: null };
  try {
    const logoDataUrl = localStorage.getItem(KEY_LOGO);
    const displayName = localStorage.getItem(KEY_NAME);
    return {
      logoDataUrl: logoDataUrl || null,
      displayName: displayName?.trim() || null,
    };
  } catch {
    return { logoDataUrl: null, displayName: null };
  }
}

/** Persist after onboarding / settings so loaders match before next bootstrap. */
export function persistBrandingLocal({ logoDataUrl, displayName } = {}) {
  if (typeof localStorage === 'undefined') return;
  try {
    if (logoDataUrl === null || logoDataUrl === '') localStorage.removeItem(KEY_LOGO);
    else if (typeof logoDataUrl === 'string') localStorage.setItem(KEY_LOGO, logoDataUrl);
    if (displayName === null || displayName === '') localStorage.removeItem(KEY_NAME);
    else if (typeof displayName === 'string' && displayName.trim()) {
      localStorage.setItem(KEY_NAME, displayName.trim());
    }
  } catch {
    /* quota or private mode */
  }
}

export function clearBrandingLocal() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(KEY_LOGO);
    localStorage.removeItem(KEY_NAME);
  } catch {
    /* ignore */
  }
}

/**
 * @param {object} opts
 * @param {object} [opts.org] — from GET /api/data (logo_url, name)
 * @param {string} [opts.logoSrcOverride] — e.g. live preview during onboarding submit
 * @param {string} [opts.brandTitleOverride]
 */
export function resolveBrandingForLoader({ org, logoSrcOverride, brandTitleOverride } = {}) {
  const stored = getStoredBranding();
  const logoSrc =
    logoSrcOverride ||
    org?.logo_url ||
    stored.logoDataUrl ||
    DEFAULT_LOGO_SRC;
  const brandTitle =
    (brandTitleOverride && String(brandTitleOverride).trim()) ||
    org?.name ||
    stored.displayName ||
    DEFAULT_BRAND_TITLE;
  return { logoSrc, brandTitle };
}
