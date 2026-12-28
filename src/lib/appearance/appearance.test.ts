import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import {
  APPEARANCE_INIT_SCRIPT,
  parseSurface,
  parseThemePreference,
  resolveTheme,
} from './appearance';

describe('appearance preferences', () => {
  it('falls back to the system theme and solid surfaces', () => {
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference('purple')).toBe('system');
    expect(parseThemePreference('dark')).toBe('dark');
    expect(parseSurface(null)).toBe('solid');
    expect(parseSurface('glass')).toBe('glass');
  });

  it('resolves the system theme from the device setting', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });
});

describe('appearance on page load', () => {
  function run(stored: Record<string, string>, systemDark = false) {
    const dataset: Record<string, string> = {};
    runInNewContext(APPEARANCE_INIT_SCRIPT, {
      document: { documentElement: { dataset } },
      localStorage: { getItem: (key: string) => stored[key] ?? null },
      matchMedia: () => ({ matches: systemDark }),
    });
    return { ...dataset };
  }

  it('follows the device when nothing is saved', () => {
    expect(run({}, true)).toEqual({ theme: 'dark', surface: 'solid' });
    expect(run({}, false)).toEqual({ theme: 'light', surface: 'solid' });
  });

  it('restores a saved theme and surface', () => {
    expect(run({ 'dms:theme': 'light', 'dms:surface': 'glass' }, true)).toEqual({
      theme: 'light',
      surface: 'glass',
    });
  });

  it('does not interrupt page loading when browser storage is blocked', () => {
    expect(() =>
      runInNewContext(APPEARANCE_INIT_SCRIPT, {
        document: { documentElement: { dataset: {} } },
        localStorage: {
          getItem: () => {
            throw new Error('Storage blocked');
          },
        },
        matchMedia: () => ({ matches: false }),
      }),
    ).not.toThrow();
  });
});
