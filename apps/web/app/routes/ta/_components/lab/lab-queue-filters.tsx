import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import { ChevronDown, Search } from 'lucide-react';
import type { FormEvent } from 'react';
import { Input } from '~/components/ui/field';

export type StatusFilter = 'all' | 'pending' | 'decided';
export type VerdictFilter = 'all' | 'violation' | 'unsure' | 'pass';

export interface FilterOption<T extends string = string> {
  value: T;
  label: string;
}

const STATUS_OPTIONS: FilterOption<StatusFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'decided', label: 'Decided' },
];

const VERDICT_OPTIONS: FilterOption<VerdictFilter>[] = [
  { value: 'all', label: 'All verdicts' },
  { value: 'violation', label: 'Violation' },
  { value: 'unsure', label: 'Unsure' },
  { value: 'pass', label: 'Sampled pass' },
];

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}) {
  return (
    <Select<string> value={value} items={options} onValueChange={(next) => onChange(next ?? 'all')}>
      <SelectTrigger
        aria-label={label}
        className="inline-flex h-8 w-full cursor-pointer items-center justify-between gap-1.5 sm:w-auto sm:justify-start rounded-[5px] border border-border-strong bg-background px-2.5 text-xs font-medium text-foreground transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-warning"
      >
        <SelectValue />
        <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent className="z-50 min-w-(--anchor-width) rounded-[6px] border border-border bg-surface p-1 text-xs shadow-lg">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="cursor-pointer rounded-[4px] px-2 py-1.5 text-foreground data-highlighted:bg-surface-muted data-selected:font-semibold"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export interface LabQueueFiltersProps {
  status: StatusFilter;
  verdictFilter: VerdictFilter;
  constraintFilter: string;
  constraintOptions: FilterOption[];
  shownCount: number;
  total: number;
  searchInput: string;
  lookupError: string | null;
  onStatusChange: (value: StatusFilter | null) => void;
  onVerdictChange: (value: string) => void;
  onConstraintChange: (value: string) => void;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function LabQueueFilters({
  status,
  verdictFilter,
  constraintFilter,
  constraintOptions,
  shownCount,
  total,
  searchInput,
  lookupError,
  onStatusChange,
  onVerdictChange,
  onConstraintChange,
  onSearchInputChange,
  onSearchSubmit,
}: LabQueueFiltersProps) {
  return (
    <>
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <SegmentedControl<StatusFilter>
          aria-label="Decision status"
          value={status}
          onValueChange={(value) => onStatusChange(value ?? null)}
          className="col-span-2 flex rounded-[5px] border border-border-strong p-0.5 sm:inline-flex"
        >
          {STATUS_OPTIONS.map((option) => (
            <SegmentedControlItem
              key={option.value}
              value={option.value}
              className="h-7 flex-1 cursor-pointer rounded-[4px] px-2.5 text-xs font-medium text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning data-checked:bg-surface-muted data-checked:text-foreground"
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <FilterSelect
          label="Checker verdict"
          value={verdictFilter}
          options={VERDICT_OPTIONS}
          onChange={onVerdictChange}
        />
        <FilterSelect
          label="Constraint"
          value={constraintFilter}
          options={constraintOptions}
          onChange={onConstraintChange}
        />
        <span className="col-span-2 font-mono text-xs text-muted tabular-nums sm:col-span-1">
          Showing {shownCount} of {total}
        </span>

        <form
          onSubmit={onSearchSubmit}
          className="relative col-span-2 flex items-center sm:ml-auto"
          noValidate
        >
          <Search
            className="pointer-events-none absolute left-2.5 size-3.5 text-muted"
            aria-hidden="true"
          />
          <Input
            id="queue-search"
            aria-label="Open submission by ID"
            aria-describedby="queue-search-hint"
            placeholder="Search email or #ID…"
            value={searchInput}
            onValueChange={onSearchInputChange}
            className="h-8 min-w-0 flex-1 pl-8 font-mono text-xs sm:w-56 sm:flex-none"
          />
          <span id="queue-search-hint" className="sr-only">
            Filters the queue by student email or submission ID. Press Enter on an ID to open that
            submission.
          </span>
        </form>
      </div>

      {lookupError ? (
        <p className="text-right text-xs font-medium text-danger">{lookupError}</p>
      ) : null}
    </>
  );
}
