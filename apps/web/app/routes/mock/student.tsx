import { CheckCircle2 } from 'lucide-react';
import { Badge } from '~/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { PageHeader } from '~/components/ui/page-header';
import { LAB, SOURCE } from './_data';
import { VerdictBadge } from './_verdict';

const RESULTS = [
  {
    code: 'NO_STD_SORT',
    verdict: 'violation' as const,
    points: -3,
    lines: [16],
    note: 'std::sort is called for ranges under 16 elements.',
    byTa: true,
  },
  { code: 'NO_VECTOR', verdict: 'pass' as const, points: 0, lines: [], note: null, byTa: false },
  {
    code: 'RECURSIVE_MERGE',
    verdict: 'pass' as const,
    points: 0,
    lines: [],
    note: 'Recursion is fine; the cutoff is covered by NO_STD_SORT.',
    byTa: true,
  },
];

export default function MockStudent() {
  const lines = SOURCE.split('\n');
  return (
    <div className="space-y-6">
      <PageHeader
        title={LAB.title}
        description={`${LAB.classCode} · Published 2026-12-14 10:00 by ta@leetkob.local`}
        actions={<Badge tone="success">Published</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader>
            <CardDescription>Your mark</CardDescription>
            <p className="font-mono text-4xl font-semibold tabular-nums">
              7<span className="text-xl text-muted">/10</span>
            </p>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Accepted</span>
              <span className="font-mono">10</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Deductions</span>
              <span className="font-mono text-danger">−3</span>
            </div>
            <p className="flex items-center gap-1.5 pt-2 text-xs text-muted">
              <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
              Counted submission #1042
            </p>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {RESULTS.map((r) => (
            <Card key={r.code}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="font-mono text-sm">{r.code}</CardTitle>
                  <div className="flex items-center gap-2">
                    {r.byTa ? <Badge>TA decision</Badge> : null}
                    <VerdictBadge verdict={r.verdict} />
                    <span
                      className={[
                        'font-mono text-sm tabular-nums',
                        r.points ? 'text-danger' : 'text-muted',
                      ].join(' ')}
                    >
                      {r.points ? `−${-r.points}` : '0'}
                    </span>
                  </div>
                </div>
                <CardDescription>
                  {LAB.constraints.find((c) => c.code === r.code)?.text}
                </CardDescription>
              </CardHeader>
              {r.note || r.lines.length ? (
                <CardContent className="space-y-3">
                  {r.note ? <p className="text-sm">{r.note}</p> : null}
                  {r.lines.map((n) => (
                    <pre
                      key={n}
                      className="flex overflow-x-auto rounded-[5px] border border-border border-l-2 border-l-danger bg-background py-1.5 font-mono text-[13px] [font-variant-ligatures:none]"
                    >
                      <span className="w-10 shrink-0 pr-3 text-right text-muted/70 select-none">
                        {n}
                      </span>
                      <code className="pr-3">{lines[n - 1]}</code>
                    </pre>
                  ))}
                </CardContent>
              ) : null}
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
