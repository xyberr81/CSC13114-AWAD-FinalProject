import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={['rounded-[6px] border border-border bg-surface', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function CardHeader({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={['flex flex-col gap-1 p-5 pb-3', className].filter(Boolean).join(' ')}
    />
  );
}

export function CardTitle({ className = '', ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      {...props}
      className={['text-base font-semibold tracking-tight text-foreground', className]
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
  return <div {...props} className={['p-5 pt-2', className].filter(Boolean).join(' ')} />;
}
