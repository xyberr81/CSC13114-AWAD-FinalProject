import {
  Dialog as UiDialog,
  DialogBackdrop as UiDialogBackdrop,
  DialogClose as UiDialogClose,
  DialogContent as UiDialogContent,
  DialogDescription as UiDialogDescription,
  DialogTitle as UiDialogTitle,
  DialogTrigger as UiDialogTrigger,
} from '@ui-sdk/react/dialog';
import type { ComponentProps } from 'react';

export const Dialog = UiDialog;
export const DialogTrigger = UiDialogTrigger;
export const DialogClose = UiDialogClose;

export function DialogBackdrop({
  className = '',
  ...props
}: ComponentProps<typeof UiDialogBackdrop>) {
  return (
    <UiDialogBackdrop
      {...props}
      className={['fixed inset-0 z-40 bg-background/80 backdrop-blur-xs', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function DialogContent({
  className = '',
  ...props
}: ComponentProps<typeof UiDialogContent>) {
  return (
    <UiDialogContent
      {...props}
      className={[
        'fixed top-1/2 left-1/2 z-50 w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2',
        'rounded-[6px] border border-border-strong bg-surface p-6 text-foreground shadow-lg',
        'focus-visible:outline-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function DialogTitle({ className = '', ...props }: ComponentProps<typeof UiDialogTitle>) {
  return (
    <UiDialogTitle
      {...props}
      className={['text-base font-semibold tracking-tight text-foreground', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function DialogDescription({
  className = '',
  ...props
}: ComponentProps<typeof UiDialogDescription>) {
  return (
    <UiDialogDescription
      {...props}
      className={['mt-1 text-sm text-muted', className].filter(Boolean).join(' ')}
    />
  );
}
