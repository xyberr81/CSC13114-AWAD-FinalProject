import {
  Field as UiField,
  FieldDescription as UiFieldDescription,
  FieldError as UiFieldError,
  FieldLabel as UiFieldLabel,
} from '@ui-sdk/react/field';
import { Input as UiInput } from '@ui-sdk/react/input';
import { Textarea as UiTextarea } from '@ui-sdk/react/textarea';
import type { ComponentProps } from 'react';

export function Field({ className = '', ...props }: ComponentProps<typeof UiField>) {
  return <UiField {...props} className={['flex flex-col gap-1.5', className].join(' ')} />;
}

export function FieldLabel({ className = '', ...props }: ComponentProps<typeof UiFieldLabel>) {
  return (
    <UiFieldLabel
      {...props}
      className={['text-xs font-medium text-foreground', className].join(' ')}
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

const CONTROL_BASE = [
  'w-full rounded-[5px] border border-border-strong bg-background px-3 text-sm text-foreground',
  'placeholder:text-muted/60 transition',
  'focus-visible:border-warning focus-visible:outline-none',
  'data-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-45',
].join(' ');

export function Input({ className = '', ...props }: ComponentProps<typeof UiInput>) {
  return (
    <UiInput {...props} className={[CONTROL_BASE, 'h-9', className].filter(Boolean).join(' ')} />
  );
}

export function Textarea({ className = '', ...props }: ComponentProps<typeof UiTextarea>) {
  return (
    <UiTextarea
      {...props}
      className={[CONTROL_BASE, 'min-h-24 py-2 leading-relaxed', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}
