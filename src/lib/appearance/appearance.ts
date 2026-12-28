/**
 * Joe UI appearance: a colour theme and a surface style, both kept in
 * localStorage and applied to <html> as data-theme / data-surface.
 *
 * data-theme is always the resolved theme ('light' | 'dark'), so the CSS
 * needs one dark block; 'system' is resolved here and re-resolved when the
 * device's setting changes (AppearanceSettings).
 */
export const THEME_STORAGE_KEY = 'dms:theme';
export const SURFACE_STORAGE_KEY = 'dms:surface';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const SURFACES = ['solid', 'glass'] as const;
export type Surface = (typeof SURFACES)[number];

export function parseThemePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function parseSurface(value: string | null): Surface {
  return value === 'glass' ? 'glass' : 'solid';
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): 'light' | 'dark' {
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}

// Runs before the page paints, on every page including login, so a dark
// theme never flashes light first. Mirrors the functions above.
export const APPEARANCE_INIT_SCRIPT = `try {
  var root = document.documentElement;
  var theme = localStorage.getItem('${THEME_STORAGE_KEY}');
  if (theme !== 'light' && theme !== 'dark') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  root.dataset.theme = theme;
  root.dataset.surface = localStorage.getItem('${SURFACE_STORAGE_KEY}') === 'glass' ? 'glass' : 'solid';
} catch (e) {}`;
