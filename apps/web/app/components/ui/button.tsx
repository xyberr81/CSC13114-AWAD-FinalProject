import { Button as UiButton } from '@ui-sdk/react/button';
import type { ComponentProps } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'icon';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.99]',
  secondary:
    'border border-border-strong bg-transparent text-foreground hover:bg-surface-muted active:scale-[0.99]',
  ghost: 'text-muted hover:bg-surface-muted hover:text-foreground',
  danger: 'bg-danger text-danger-foreground hover:opacity-90 active:scale-[0.99]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  /** Square, for an icon-only button: give it an `aria-label`. */
  icon: 'size-8 shrink-0',
};

export interface ButtonProps extends ComponentProps<typeof UiButton> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <UiButton
      {...props}
      className={[
        'inline-flex cursor-pointer items-center justify-center rounded-[5px] font-medium transition',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning',
        'disabled:pointer-events-none disabled:opacity-45 data-pending:opacity-65',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}
