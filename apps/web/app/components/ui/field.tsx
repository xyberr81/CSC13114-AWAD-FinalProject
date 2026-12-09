import {
  Field as UiField,
  FieldDescription as UiFieldDescription,
  FieldError as UiFieldError,
  FieldLabel as UiFieldLabel,
} from '@ui-sdk/react/field';
import { Input as UiInput } from '@ui-sdk/react/input';
import type { ComponentProps } from 'react';

export function Field({ className = '', ...props }: ComponentProps<typeof UiField>) {
  return <UiField {...props} className={['flex flex-col gap-1.5', className].join(' ')} />;
}

export function FieldLabel({ className = '', ...props }: ComponentProps<typeof UiFieldLabel>) {
  return (
    <UiFieldLabel
      {...props}
      className={['text-sm font-medium text-foreground', className].join(' ')}
    />
  );
}

export function FieldDescription({
  className = '',
  ...props
}: ComponentProps<typeof UiFieldDescription>) {
  return <UiFieldDescription {...props} className={['text-xs text-muted', className].join(' ')} />;
}

export function FieldError({ className = '', ...props }: ComponentProps<typeof UiFieldError>) {
  return (
    <UiFieldError {...props} className={['text-xs font-medium text-danger', className].join(' ')} />
  );
}

export function Input({ className = '', ...props }: ComponentProps<typeof UiInput>) {
  return (
    <UiInput
      {...props}
      className={[
        'h-9 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground',
        'placeholder:text-muted/70 transition',
        'focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/25',
        'data-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-50',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}
