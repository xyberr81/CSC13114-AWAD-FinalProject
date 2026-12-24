import {
  Field as UiField,
  FieldDescription as UiFieldDescription,
  FieldError as UiFieldError,
  FieldLabel as UiFieldLabel,
} from '@ui-sdk/react/field';
import { Input as UiInput } from '@ui-sdk/react/input';
import {
  PasswordInput as UiPasswordInput,
  PasswordInputControl as UiPasswordInputControl,
  PasswordInputToggle as UiPasswordInputToggle,
} from '@ui-sdk/react/password-input';
import { Textarea as UiTextarea } from '@ui-sdk/react/textarea';
import { Eye, EyeOff } from 'lucide-react';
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

export function PasswordInput({
  className = '',
  maxLength,
  ...props
}: Omit<ComponentProps<typeof UiPasswordInput>, 'children'> & { maxLength?: number }) {
  return (
    <UiPasswordInput
      {...props}
      className={[
        'flex h-9 w-full items-center rounded-[5px] border border-border-strong bg-background',
        'pr-1 pl-3 text-sm text-foreground transition',
        'focus-within:border-warning has-data-invalid:border-danger',
        'data-disabled:cursor-not-allowed data-disabled:opacity-45',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <UiPasswordInputControl
        maxLength={maxLength}
        className="h-full min-w-0 flex-1 bg-transparent outline-none"
      />
      <UiPasswordInputToggle
        aria-label="Show password"
        className={[
          'inline-flex size-7 items-center justify-center rounded-[4px] text-muted transition',
          'hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning',
        ].join(' ')}
      >
        {(state) =>
          state.visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )
        }
      </UiPasswordInputToggle>
    </UiPasswordInput>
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
