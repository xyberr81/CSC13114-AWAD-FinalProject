import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { Field, FieldDescription, FieldLabel, Input, Textarea } from '~/components/ui/field';
import { LAB, REVIEW, SOURCE, type Verdict } from './_data';
import { VerdictBadge } from './_verdict';

const GUTTER: Record<Verdict, string> = {
  violation: 'border-l-danger bg-danger-surface',
  unsure: 'border-l-warning bg-warning-surface',
  pass: 'border-l-success bg-success-surface',
};

export default function MockReview() {
  const [active, setActive] = useState(REVIEW[0]!.code);
  const current = REVIEW.find((r) => r.code === active)!;
  const lines = SOURCE.split('\n');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/mock/lab"
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {LAB.title}
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" aria-label="Previous submission">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <span className="font-mono text-xs text-muted tabular-nums">2 / 3 in queue</span>
          <Button variant="ghost" size="sm" aria-label="Next submission">
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="font-mono text-xl font-semibold tracking-tight">#1042</h1>
          <p className="text-sm text-muted">
            Student <span className="font-mono">22127001</span> · Accepted · main.cpp · 31 lines
          </p>
        </div>
        <Badge tone="success">Accepted</Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          aria-label="Source"
          className="overflow-hidden rounded-[6px] border border-border bg-surface"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-2 text-xs text-muted">
            <span className="font-mono">main.cpp</span>
            <span>
              Showing evidence for <code className="font-mono text-foreground">{current.code}</code>
            </span>
          </div>
          <pre className="overflow-x-auto py-2 font-mono text-[13px] leading-6 [font-variant-ligatures:none]">
            {lines.map((text, i) => {
              const n = i + 1;
              const hit = current.lines.includes(n);
              return (
                <div
                  key={n}
                  className={[
                    'flex border-l-2',
                    hit ? GUTTER[current.verdict] : 'border-l-transparent',
                  ].join(' ')}
                >
                  <span className="w-12 shrink-0 pr-4 text-right text-muted/70 select-none tabular-nums">
                    {n}
                  </span>
                  <code className="pr-4 whitespace-pre">{text || ' '}</code>
                </div>
              );
            })}
          </pre>
        </section>

        <aside aria-label="Verdicts" className="space-y-3">
          {REVIEW.map((r) => {
            const selected = r.code === active;
            return (
              <div
                key={r.code}
                className={[
                  'rounded-[6px] border bg-surface transition',
                  selected ? 'border-border-strong' : 'border-border',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => setActive(r.code)}
                  aria-pressed={selected}
                  className="flex w-full cursor-pointer flex-col gap-2 p-4 text-left focus-visible:outline-2 focus-visible:outline-warning"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-xs font-semibold">{r.code}</code>
                    <VerdictBadge verdict={r.verdict} />
                  </div>
                  <p className="text-xs/relaxed text-muted">{r.evidence}</p>
                  <p className="font-mono text-[11px] text-muted/80">
                    {r.source} · {r.lines.length ? `lines ${r.lines.join(', ')}` : 'no lines'}
                  </p>
                </button>
                {selected && r.verdict !== 'pass' ? (
                  <div className="flex gap-2 border-t border-border p-3">
                    <DecisionDialog code={r.code} verdict="violation" lines={r.lines} />
                    <DecisionDialog code={r.code} verdict="pass" lines={[]} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </aside>
      </div>
    </div>
  );
}

function DecisionDialog({
  code,
  verdict,
  lines,
}: {
  code: string;
  verdict: 'pass' | 'violation';
  lines: number[];
}) {
  const isViolation = verdict === 'violation';
  return (
    <Dialog>
      <DialogTrigger
        className={[
          'h-8 flex-1 cursor-pointer rounded-[5px] px-3 text-xs font-medium transition',
          isViolation
            ? 'bg-danger text-danger-foreground hover:opacity-90'
            : 'border border-border-strong hover:bg-surface-muted',
        ].join(' ')}
      >
        {isViolation ? 'Confirm violation' : 'Mark as pass'}
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{isViolation ? 'Confirm violation' : 'Overrule to pass'}</DialogTitle>
        <DialogDescription>
          Your decision replaces the checker&apos;s verdict for{' '}
          <code className="font-mono">{code}</code>. The checker&apos;s evidence is kept in the log.
        </DialogDescription>
        <form className="mt-5 space-y-4" onSubmit={(e) => e.preventDefault()}>
          {isViolation ? (
            <Field name="lines">
              <FieldLabel>Lines</FieldLabel>
              <Input defaultValue={lines.join(', ')} className="font-mono" />
              <FieldDescription>Comma-separated line numbers the student sees.</FieldDescription>
            </Field>
          ) : null}
          <Field name="note">
            <FieldLabel>Note to student</FieldLabel>
            <Textarea
              placeholder={
                isViolation ? 'std::sort is called for ranges under 16 elements.' : 'Optional'
              }
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <DialogClose className="h-9 cursor-pointer rounded-[5px] px-4 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground">
              Cancel
            </DialogClose>
            <Button type="submit" variant={isViolation ? 'danger' : 'primary'}>
              Save decision
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
