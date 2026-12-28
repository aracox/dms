import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

/**
 * Joe UI actions. Filled buttons use the action / danger tokens, which carry
 * their own on-colour in both themes (brand-blue and brand-red are inks).
 * Secondary is Joe UI's "quiet" action: outlined, no fill.
 */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-action text-on-action border-action-border hover:bg-action-hover',
  secondary: 'bg-transparent text-ink border-border-strong hover:bg-brand-blue-soft',
  ghost: 'bg-transparent text-ink-muted border-transparent hover:bg-surface-sunken hover:text-ink',
  destructive: 'bg-danger text-on-danger border-danger hover:bg-danger-hover',
  link: 'bg-transparent text-ink-muted border-transparent underline underline-offset-2 hover:text-ink',
};

/** Compact table actions, standard controls, and Joe UI's 44 px form actions. */
const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 border px-2.5 text-caption',
  md: 'h-10 gap-2 border px-4 text-body-sm',
  lg: 'h-11 gap-2 border px-5 text-body',
};

/**
 * Exported so the handful of navigation targets styled as buttons (`<Link>`,
 * `<a>`) can share one definition instead of re-deriving the string. Prefer
 * `<Button>` for anything that performs an action.
 */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
) {
  return cn(
    'font-display inline-flex shrink-0 items-center justify-center rounded-md font-semibold',
    'transition-colors duration-[170ms] enabled:active:translate-y-px motion-reduce:transform-none',
    'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-sunken disabled:text-ink-subtle disabled:shadow-none',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

/**
 * The app's only button. Before this existed every call site hand-rolled its
 * own Tailwind string, so no two buttons agreed on height, radius, or focus
 * treatment.
 *
 * `type` defaults to "button": an unqualified <button> inside a <form> submits
 * it, which is rarely what a row-level action wants. Pass type="submit"
 * explicitly on the button that is meant to submit.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}
