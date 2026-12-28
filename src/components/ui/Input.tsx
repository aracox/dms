import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

/**
 * Joe UI fields: a strong 1px edge, and on focus a 2px outline set 2px off it.
 * The border itself never thickens, so dense meter/billing forms, where
 * fields sit shoulder to shoulder, do not reflow by a pixel on focus.
 */
const CONTROL_BASE = [
  'bg-surface h-10 w-full rounded-md border px-3 py-1.5 text-body-sm text-ink',
  'transition-colors duration-[170ms]',
  'placeholder:text-ink-subtle',
  'focus:outline-2 focus:outline-offset-2 focus:outline-ink-muted',
  '[&[readonly]]:bg-surface-muted [&[readonly]]:border-border',
  'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted disabled:hover:border-border',
].join(' ');

const CONTROL_TONE = {
  default: 'border-border-strong hover:border-brand-blue-deep',
  error: 'border-brand-red hover:border-brand-red focus:outline-brand-red',
} as const;

function controlClasses(invalid: boolean | undefined, className: string | undefined) {
  return cn(CONTROL_BASE, invalid ? CONTROL_TONE.error : CONTROL_TONE.default, className);
}

export function Input({
  invalid,
  className,
  ...props
}: ComponentProps<'input'> & { invalid?: boolean }) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={controlClasses(invalid, className)}
      {...props}
    />
  );
}

export function Textarea({
  invalid,
  className,
  ...props
}: ComponentProps<'textarea'> & { invalid?: boolean }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={controlClasses(invalid, cn('h-auto min-h-25 resize-y py-2', className))}
      {...props}
    />
  );
}

export function Select({
  invalid,
  className,
  children,
  ...props
}: ComponentProps<'select'> & { invalid?: boolean }) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={controlClasses(invalid, cn('pr-8', className))}
      {...props}
    >
      {children}
    </select>
  );
}

/**
 * Label + control + helper/error, with the spec's label (14px/500, 6px gap)
 * and helper/error (12px, 4px gap) treatments.
 *
 * `error` wins over `hint` when both are present -- a stale hint under a failed
 * field reads as contradictory advice.
 */
export function FormField({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={htmlFor} className="text-ink text-body-sm mb-1.5 block font-semibold">
        {label}
        {required ? (
          <span className="text-brand-red-deep ml-0.5" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className="text-brand-red-deep text-caption mt-1 font-normal">{error}</p>
      ) : hint ? (
        <p className="text-ink-muted text-caption mt-1 font-normal">{hint}</p>
      ) : null}
    </div>
  );
}
