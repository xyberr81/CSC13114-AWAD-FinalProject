import { AlertCircle } from 'lucide-react';
import type { ApiProblemError } from '~/api/problem';

export interface ProblemAlertProps {
  error: ApiProblemError | null | undefined;
}

export function ProblemAlert({ error }: ProblemAlertProps) {
  if (!error) return null;
  const { title, detail, errors } = error.problem;

  return (
    <div
      role="alert"
      className="flex gap-2.5 rounded-lg border border-danger/25 bg-danger-surface px-3.5 py-3 text-sm text-danger"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-xs/relaxed opacity-90">{detail}</p>
        {errors && errors.length > 0 && (
          <ul className="list-disc pl-4 text-xs">
            {errors.map((item, idx) => {
              const target = item.pointer ?? item.parameter ?? '';
              return (
                <li key={`${target}-${idx}`}>
                  {target ? <code className="font-mono">{target}</code> : null}
                  {target ? ': ' : ''}
                  {item.detail}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
