'use client';

import { Layers, Monitor, Moon, Settings, Square, Sun } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';

import {
  parseSurface,
  parseThemePreference,
  resolveTheme,
  SURFACE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  type Surface,
  type ThemePreference,
} from '@/lib/appearance/appearance';
import { cn } from '@/lib/utils/cn';

const APPEARANCE_CHANGE_EVENT = 'dms:appearance-change';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void) {
  window.addEventListener(APPEARANCE_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(APPEARANCE_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice still applies until the page is reloaded.
  }
  window.dispatchEvent(new Event(APPEARANCE_CHANGE_EVENT));
}

/**
 * Theme (system / light / dark) and surface (Solid / Liquid Glass), saved on
 * this device. The page-load script in lib/appearance applies them before
 * paint; this keeps <html> in step afterwards, including when the device
 * switches between light and dark while the theme follows it.
 */
export function AppearanceSettings() {
  const t = useTranslations('appearance');
  const [open, setOpen] = useState(false);
  const theme = useSyncExternalStore(
    subscribe,
    () => parseThemePreference(read(THEME_STORAGE_KEY)),
    () => 'system' as ThemePreference,
  );
  const surface = useSyncExternalStore(
    subscribe,
    () => parseSurface(read(SURFACE_STORAGE_KEY)),
    () => 'solid' as Surface,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const media = matchMedia(DARK_QUERY);
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(theme, media.matches);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.surface = surface;
  }, [surface]);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t('open')}
        aria-expanded={open}
        aria-controls="appearance-settings-panel"
        className="border-border text-ink-muted hover:bg-surface-sunken hover:text-ink flex size-10 items-center justify-center rounded-md border transition-colors"
        onClick={() => setOpen((current) => !current)}
      >
        <Settings size={18} aria-hidden="true" />
      </button>

      {open ? (
        <section
          id="appearance-settings-panel"
          aria-labelledby={titleId}
          className="glass border-border absolute top-12 right-0 z-20 w-76 rounded-lg border p-4 shadow-xl"
        >
          <h2 id={titleId} className="text-ink font-display text-body-sm font-semibold">
            {t('title')}
          </h2>

          <Segmented
            legend={t('theme')}
            value={theme}
            onChange={(value) => save(THEME_STORAGE_KEY, value)}
            options={[
              { value: 'system', label: t('themeSystem'), icon: <Monitor size={15} /> },
              { value: 'light', label: t('themeLight'), icon: <Sun size={15} /> },
              { value: 'dark', label: t('themeDark'), icon: <Moon size={15} /> },
            ]}
          />

          <Segmented
            legend={t('surface')}
            value={surface}
            onChange={(value) => save(SURFACE_STORAGE_KEY, value)}
            options={[
              { value: 'solid', label: t('surfaceSolid'), icon: <Square size={15} /> },
              { value: 'glass', label: t('surfaceGlass'), icon: <Layers size={15} /> },
            ]}
          />

          <p className="text-ink-muted text-caption mt-3">{t('hint')}</p>
        </section>
      ) : null}
    </div>
  );
}

/** A row of radio buttons styled as Joe UI choices. */
function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string; icon: React.ReactNode }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="mt-4">
      <legend className="text-ink-muted text-caption mb-1.5 font-medium">{legend}</legend>
      <div className="flex gap-1.5">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'text-body-sm flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2',
              'has-focus-visible:outline-ink transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
              option.value === value
                ? 'border-selection bg-brand-blue-soft text-ink font-semibold'
                : 'border-border text-ink-muted hover:bg-surface-sunken hover:text-ink',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span aria-hidden="true">{option.icon}</span>
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
