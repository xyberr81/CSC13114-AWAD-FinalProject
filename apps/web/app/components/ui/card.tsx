import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={['rounded-xl border border-border bg-surface shadow-xs', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function CardHeader({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={['flex flex-col gap-1 p-6 pb-4', className].filter(Boolean).join(' ')}
    />
  );
}

export function CardTitle({ className = '', ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      {...props}
      className={['text-lg font-semibold tracking-tight text-foreground', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function CardDescription({
  className = '',
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} className={['text-sm text-muted', className].filter(Boolean).join(' ')} />;
}

export function CardContent({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={['p-6 pt-2', className].filter(Boolean).join(' ')} />;
}
