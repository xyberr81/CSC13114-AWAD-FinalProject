import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { ChevronDown, CircleAlert, CircleCheck, CircleDashed } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '~/components/ui/button';
import { Card, CardTitle } from '~/components/ui/card';
import { Field, FieldError, FieldLabel } from '~/components/ui/field';
import { NumberInput } from '~/components/ui/number-input';
import { DeadlinePicker } from './deadline-picker';
import { formatDeadlineRelative, toRfc3339Local } from '../shared/domain';
import {
  LAB_LIMITS,
  PAYLOAD_LIMIT_BYTES,
  PAYLOAD_WARN_BYTES,
  formatBytes,
  sumDeductions,
  testReadiness,
} from './lab-authoring';
import type { ConstraintDraft } from './lab-constraints-section';
import { LABEL_CLASS, SECTION_TITLE_CLASS } from './lab-statement-section';
import type { TestDraft } from './lab-tests-section';

export const DEFAULT_TIME_LIMIT_MS = 1000;
export const DEFAULT_MEMORY_LIMIT_MB = 256;

type SectionId = 'statement' | 'constraints' | 'tests' | 'deadline';

const SECTION_IDS: readonly SectionId[] = ['statement', 'constraints', 'tests', 'deadline'];
const RAIL_CARD_HEADER = 'px-4 pt-4 pb-2';

function sectionOf(key: string): SectionId | null {
  if (key === 'title' || key === 'statement') return 'statement';
  if (key.startsWith('constraints')) return 'constraints';
  if (key.startsWith('tests')) return 'tests';
  if (key === 'deadline') return 'deadline';
  return null;
}

function sectionsOf(errors: Readonly<Record<string, string>>): Set<SectionId> {
  const sections = new Set<SectionId>();
  for (const key of Object.keys(errors)) {
    const section = sectionOf(key);
    if (section) sections.add(section);
  }
  return sections;
}

function jumpToSection(event: MouseEvent<HTMLAnchorElement>, section: SectionId) {
  event.preventDefault();
  document.getElementById(`section-${section}`)?.scrollIntoView?.({ block: 'start' });
}

interface LabSummaryRailProps {
  title: string;
  constraints: readonly ConstraintDraft[];
  tests: readonly TestDraft[];
  deadline: string;
  onDeadlineChange: (value: string) => void;
  timeLimitMs: number | null;
  onTimeLimitMsChange: (value: number | null) => void;
  memoryLimitMb: number | null;
  onMemoryLimitMbChange: (value: number | null) => void;
  /** Errors on screen: server problem plus client errors once submit was tried. */
  fieldErrors: Readonly<Record<string, string>>;
  /** Every current client validation error, shown or not; drives "Incomplete". */
  clientErrors: Readonly<Record<string, string>>;
  payloadBytes: number;
  isPending: boolean;
  cancelHref: string;
  onLeave: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export function LabSummaryRail({
  title,
  constraints,
  tests,
  deadline,
  onDeadlineChange,
  timeLimitMs,
  onTimeLimitMsChange,
  memoryLimitMb,
  onMemoryLimitMbChange,
  fieldErrors,
  clientErrors,
  payloadBytes,
  isPending,
  cancelHref,
  onLeave,
}: LabSummaryRailProps) {
  const [limitsOpen, setLimitsOpen] = useState(false);

  const attentionCount = Object.keys(fieldErrors).length;
  const limitsHaveErrors = Boolean(fieldErrors.timeLimitMs || fieldErrors.memoryLimitMb);
  const payloadOverLimit = payloadBytes > PAYLOAD_LIMIT_BYTES;
  const payloadNearLimit = payloadBytes > PAYLOAD_WARN_BYTES;

  const deductionSummary = sumDeductions(constraints);
  const populatedConstraints = constraints.filter((c) => c.code.trim() && c.text.trim());
  const populatedDeductions = sumDeductions(populatedConstraints);
  const deadlineRelative = formatDeadlineRelative(toRfc3339Local(deadline));

  const sectionErrors = sectionsOf(fieldErrors);
  const sectionIncomplete = sectionsOf(clientErrors);
  const testsReadiness = testReadiness(tests);
  if (testsReadiness.filled === 0) sectionIncomplete.add('tests');
  const readyCount = SECTION_IDS.filter(
    (section) => !sectionErrors.has(section) && !sectionIncomplete.has(section),
  ).length;

  const summaryRows: { section: SectionId; label: string; value: string }[] = [
    { section: 'statement', label: 'Statement', value: title.trim() ? 'Written' : 'Untitled' },
    {
      section: 'constraints',
      label: 'Constraints',
      value: `${populatedConstraints.length} ${populatedConstraints.length === 1 ? 'rule' : 'rules'} · −${populatedDeductions.total} / 10 pts`,
    },
    {
      section: 'tests',
      label: 'Test cases',
      value:
        testsReadiness.empty > 0
          ? `${testsReadiness.empty} empty`
          : `${tests.length} / ${LAB_LIMITS.testsMax}`,
    },
    { section: 'deadline', label: 'Deadline', value: deadlineRelative || 'Not set' },
  ];

  return (
    <aside className="space-y-3 lg:sticky lg:top-16 lg:self-start">
      <Card id="section-deadline" className="scroll-mt-20">
        <div className={RAIL_CARD_HEADER}>
          <CardTitle className={SECTION_TITLE_CLASS}>Deadline</CardTitle>
        </div>
        <div className="px-4 pb-4">
          <DeadlinePicker
            value={deadline}
            onChange={onDeadlineChange}
            error={fieldErrors.deadline}
          />
        </div>
      </Card>

      <Card>
        <Collapsible
          open={limitsOpen || limitsHaveErrors}
          onOpenChange={(next) => setLimitsOpen(next)}
        >
          <CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-surface-muted/40 focus-visible:outline-2 focus-visible:outline-warning">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold tracking-tight text-foreground">Runtime limits</p>
              <p className="font-mono text-xs text-muted tabular-nums">
                {timeLimitMs ?? DEFAULT_TIME_LIMIT_MS} ms ·{' '}
                {memoryLimitMb ?? DEFAULT_MEMORY_LIMIT_MB} MB
              </p>
            </div>
            <ChevronDown
              className="size-4 shrink-0 text-muted transition-transform group-data-open:rotate-180"
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsiblePanel className="border-t border-border p-4">
            <div className="grid grid-cols-2 gap-3">
              <Field name="timeLimitMs" invalid={Boolean(fieldErrors.timeLimitMs)}>
                <FieldLabel className={LABEL_CLASS}>Time (ms)</FieldLabel>
                <NumberInput
                  min={LAB_LIMITS.timeLimitMs.min}
                  max={LAB_LIMITS.timeLimitMs.max}
                  step={500}
                  value={timeLimitMs}
                  onValueChange={onTimeLimitMsChange}
                />
                {fieldErrors.timeLimitMs ? (
                  <FieldError>{fieldErrors.timeLimitMs}</FieldError>
                ) : null}
              </Field>

              <Field name="memoryLimitMb" invalid={Boolean(fieldErrors.memoryLimitMb)}>
                <FieldLabel className={LABEL_CLASS}>Memory (MB)</FieldLabel>
                <NumberInput
                  min={LAB_LIMITS.memoryLimitMb.min}
                  max={LAB_LIMITS.memoryLimitMb.max}
                  step={64}
                  value={memoryLimitMb}
                  onValueChange={onMemoryLimitMbChange}
                />
                {fieldErrors.memoryLimitMb ? (
                  <FieldError>{fieldErrors.memoryLimitMb}</FieldError>
                ) : null}
              </Field>
            </div>
          </CollapsiblePanel>
        </Collapsible>
      </Card>

      <Card>
        <div className={RAIL_CARD_HEADER}>
          <CardTitle className={SECTION_TITLE_CLASS}>Summary</CardTitle>
        </div>
        <div className="space-y-3 px-4 pb-4">
          <nav aria-label="Form sections">
            <ul className="-mx-2 space-y-0.5 text-xs">
              {summaryRows.map((row) => (
                <li key={row.section}>
                  <a
                    href={`#section-${row.section}`}
                    onClick={(event) => jumpToSection(event, row.section)}
                    className="flex items-center justify-between gap-2 rounded-[4px] px-2 py-1 transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-warning"
                  >
                    <span className="flex items-center gap-1.5 text-muted">
                      <SectionStatus
                        section={row.section}
                        hasError={sectionErrors.has(row.section)}
                        incomplete={sectionIncomplete.has(row.section)}
                      />
                      {row.label}
                    </span>
                    <span
                      className={[
                        'font-mono font-medium tabular-nums',
                        row.section === 'constraints' && deductionSummary.exceedsTen
                          ? 'text-warning'
                          : 'text-foreground',
                      ].join(' ')}
                    >
                      {row.value}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <p className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
            <span className="text-muted">Payload</span>
            <span
              className={[
                'font-mono tabular-nums',
                payloadOverLimit
                  ? 'text-danger'
                  : payloadNearLimit
                    ? 'text-warning'
                    : 'text-foreground',
              ].join(' ')}
            >
              {formatBytes(payloadBytes)} / 8 MiB
            </span>
          </p>

          {deductionSummary.exceedsTen ? (
            <p className="rounded-[4px] border border-warning/30 border-l-2 border-l-warning bg-warning-surface px-2.5 py-2 text-xs text-foreground">
              Total deductions exceed 10 pts. Final student scores floor at 0.
            </p>
          ) : null}

          {payloadOverLimit ? (
            <p className="text-xs font-medium text-danger">
              The lab is over the 8 MiB request limit. Shorten or remove large test cases.
            </p>
          ) : null}

          {attentionCount > 0 ? (
            <p className="text-xs font-medium text-danger">
              {attentionCount} {attentionCount === 1 ? 'field needs' : 'fields need'} attention
            </p>
          ) : null}

          <p className="font-mono text-xs text-muted tabular-nums">
            {readyCount} of {SECTION_IDS.length} ready
          </p>

          <div className="space-y-2">
            <Button
              type="submit"
              className="min-h-10 w-full sm:min-h-9"
              disabled={isPending || payloadOverLimit}
            >
              {isPending ? 'Creating lab…' : 'Create lab'}
            </Button>
            <div className="flex items-center justify-between gap-2">
              <Link
                to={cancelHref}
                onClick={onLeave}
                className="inline-flex min-h-10 items-center rounded-[5px] px-2 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground sm:min-h-8"
              >
                Cancel
              </Link>
              <p className="hidden text-[11px] text-muted sm:block">
                <kbd className="font-mono">Ctrl</kbd> + <kbd className="font-mono">Enter</kbd> to
                create
              </p>
            </div>
          </div>
        </div>
      </Card>
    </aside>
  );
}

function SectionStatus({
  section,
  hasError,
  incomplete,
}: {
  section: SectionId;
  hasError: boolean;
  incomplete: boolean;
}) {
  if (hasError) {
    return <CircleAlert className="size-3.5 text-danger" aria-label="Needs attention" />;
  }
  if (incomplete) {
    return (
      <CircleDashed
        className={['size-3.5', section === 'tests' ? 'text-warning' : 'text-muted'].join(' ')}
        aria-label="Incomplete"
      />
    );
  }
  return <CircleCheck className="size-3.5 text-success" aria-label="Ready" />;
}
