/** Client-side branding (company logo + name) for loaders before/without full bootstrap. */

const KEY_LOGO = 'dos_branding_logo_data_url';
const KEY_NAME = 'dos_branding_display_name';
const KEY_ACCENT = 'dos_branding_accent_color';

export const DEFAULT_LOGO_SRC = `${import.meta.env.BASE_URL}company-logo.svg`;
export const DEFAULT_BRAND_TITLE = 'PMsalad';
export const DEFAULT_ACCENT_COLOR = '#4D6483';

function isHexColor(value) {
  return typeof value === 'string' && /^#([0-9a-fA-F]{6})$/.test(value.trim());
}

function hexToRgb(hex) {
  const v = hex.replace('#', '');
  return {
    r: parseInt(v.slice(0, 2), 16),
    g: parseInt(v.slice(2, 4), 16),
    b: parseInt(v.slice(4, 6), 16),
  };
}

function rgbToTriplet({ r, g, b }) {
  return `${r} ${g} ${b}`;
}

/** Mix color A towards color B by ratio (0..1). */
function mixRgb(a, b, ratio) {
  const t = Math.max(0, Math.min(1, ratio));
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

export function getStoredBranding() {
  if (typeof localStorage === 'undefined') return { logoDataUrl: null, displayName: null, accentColor: null };
  try {
    const logoDataUrl = localStorage.getItem(KEY_LOGO);
    const displayName = localStorage.getItem(KEY_NAME);
    const accentColorRaw = localStorage.getItem(KEY_ACCENT);
    return {
      logoDataUrl: logoDataUrl || null,
      displayName: displayName?.trim() || null,
      accentColor: isHexColor(accentColorRaw) ? accentColorRaw.trim().toUpperCase() : null,
    };
  } catch {
    return { logoDataUrl: null, displayName: null, accentColor: null };
  }
}

/** Persist after onboarding / settings so loaders match before next bootstrap. */
export function persistBrandingLocal({ logoDataUrl, displayName, accentColor } = {}) {
  if (typeof localStorage === 'undefined') return;
  try {
    if (logoDataUrl === null || logoDataUrl === '') localStorage.removeItem(KEY_LOGO);
    else if (typeof logoDataUrl === 'string') localStorage.setItem(KEY_LOGO, logoDataUrl);
    if (displayName === null || displayName === '') localStorage.removeItem(KEY_NAME);
    else if (typeof displayName === 'string' && displayName.trim()) {
      localStorage.setItem(KEY_NAME, displayName.trim());
    }
    if (accentColor === null || accentColor === '') localStorage.removeItem(KEY_ACCENT);
    else if (isHexColor(accentColor)) {
      localStorage.setItem(KEY_ACCENT, accentColor.trim().toUpperCase());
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
    localStorage.removeItem(KEY_ACCENT);
  } catch {
    /* ignore */
  }
}

/** Read `workspaceBrand` from persisted auth user (splash before bootstrap, full page refresh). */
export function getWorkspaceBrandFromAuthUser() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem('dos_user');
    if (!raw) return null;
    const u = JSON.parse(raw);
    const b = u?.workspaceBrand;
    if (!b || typeof b !== 'object') return null;
    const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null;
    const logo_url = b.logo_url != null && b.logo_url !== '' ? String(b.logo_url) : null;
    const primary_color =
      typeof b.primary_color === 'string' && b.primary_color.trim()
        ? b.primary_color.trim().toUpperCase()
        : null;
    if (!name && !logo_url && !primary_color) return null;
    return { name, logo_url, primary_color };
  } catch {
    return null;
  }
}

/** After login / refresh — align loader keys with server workspace branding. */
export function persistBrandingFromAuthUser(user) {
  const b = user?.workspaceBrand;
  if (!b || typeof b !== 'object') return;
  const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null;
  const logo =
    b.logo_url != null && b.logo_url !== '' ? String(b.logo_url) : null;
  const accent =
    typeof b.primary_color === 'string' && b.primary_color.trim()
      ? b.primary_color.trim().toUpperCase()
      : null;
  persistBrandingLocal({
    logoDataUrl: logo,
    displayName: name,
    ...(accent ? { accentColor: accent } : {}),
  });
}

/** Apply runtime CSS accent from org/local branding. */
export function applyWorkspaceAccent(org) {
  if (typeof document === 'undefined') return;
  const stored = getStoredBranding();
  const color = isHexColor(org?.primary_color)
    ? org.primary_color.trim().toUpperCase()
    : stored.accentColor || DEFAULT_ACCENT_COLOR;

  const accent = hexToRgb(color);
  const white = { r: 255, g: 255, b: 255 };
  const mint = { r: 102, g: 187, b: 153 };

  // Workspace theme tinting: accent + lighter mint companion + page/background surfaces.
  const accent2 = mixRgb(accent, mint, 0.45);
  // Keep workspace surfaces very light regardless of chosen color.
  const bg = mixRgb(white, accent, 0.06);         // page wash (94% white)
  const surface2 = mixRgb(white, accent2, 0.10);  // panel tint (90% white)
  const border = mixRgb(white, accent, 0.20);     // subtle colored border

  const root = document.documentElement;
  root.style.setProperty('--dos-accent', rgbToTriplet(accent));
  root.style.setProperty('--dos-accent2', rgbToTriplet(accent2));
  root.style.setProperty('--dos-bg', rgbToTriplet(bg));
  root.style.setProperty('--dos-surface2', rgbToTriplet(surface2));
  root.style.setProperty('--dos-border', rgbToTriplet(border));
}

/** Restore default theme accent (from `index.css` :root). Use on auth/onboarding so workspace brand does not tint those screens. */
export function resetWorkspaceAccentToDefault() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.removeProperty('--dos-accent');
  root.style.removeProperty('--dos-accent2');
  root.style.removeProperty('--dos-bg');
  root.style.removeProperty('--dos-surface2');
  root.style.removeProperty('--dos-border');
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
