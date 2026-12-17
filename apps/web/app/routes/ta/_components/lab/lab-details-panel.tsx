import type { paths } from '~/api/schema';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { MarkdownPreview } from '../shared/markdown-preview';

export type LabDetails =
  paths['/v1/labs/{labId}']['get']['responses'][200]['content']['application/json'];

export function LabDetailsPanel({ lab }: { lab: LabDetails | undefined }) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Problem statement</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {lab?.statement ? (
            <MarkdownPreview source={lab.statement} />
          ) : (
            <p className="text-sm text-muted">—</p>
          )}
          <div className="flex flex-wrap gap-4 border-t border-border pt-3 font-mono text-xs text-muted">
            <span>Time limit: {lab?.timeLimitMs ?? '—'} ms</span>
            <span>Memory limit: {lab?.memoryLimitMb ?? '—'} MB</span>
          </div>
          {lab?.reviewNotice ? (
            <div className="rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs text-muted">
              {lab.reviewNotice}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Constraints</CardTitle>
        </CardHeader>
        <CardContent>
          {lab?.constraints && lab.constraints.length > 0 ? (
            <ul className="divide-y divide-border">
              {lab.constraints.map((c) => (
                <li
                  key={c.code}
                  className="flex flex-wrap items-baseline justify-between gap-3 py-3 first:pt-0 last:pb-0 text-sm"
                >
                  <div className="space-y-0.5">
                    <code className="font-mono text-xs font-semibold text-foreground">
                      {c.code}
                    </code>
                    <p className="text-xs text-muted">{c.text}</p>
                  </div>
                  <span className="font-mono text-xs font-medium text-danger tabular-nums">
                    -{c.deduction} pts
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No constraints configured.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
