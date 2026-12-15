import type {
  HTMLAttributes,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';

export function Table({ className = '', ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto rounded-[6px] border border-border bg-surface">
      <table
        {...props}
        className={['w-full border-collapse text-left text-sm tabular-nums', className]
          .filter(Boolean)
          .join(' ')}
      />
    </div>
  );
}

export function TableHead({ className = '', ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      {...props}
      className={['border-b border-border bg-surface-muted/60 text-xs text-muted', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function TableBody({ className = '', ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody {...props} className={['divide-y divide-border', className].filter(Boolean).join(' ')} />
  );
}

export function TableRow({ className = '', ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      {...props}
      className={['transition-colors hover:bg-surface-muted/40', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function TableHeaderCell({
  className = '',
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      {...props}
      className={['px-4 py-2.5 font-medium tracking-wide', className].filter(Boolean).join(' ')}
    />
  );
}

export function TableCell({ className = '', ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td {...props} className={['px-4 py-3 text-foreground', className].filter(Boolean).join(' ')} />
  );
}
