import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker as UiDatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger,
  type DatePickerValue,
} from '@ui-sdk/react/date-picker';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';

export interface DatePickerProps {
  value: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function DatePicker({
  value,
  onValueChange,
  placeholder = 'YYYY-MM-DD',
  disabled = false,
  ariaLabel,
}: DatePickerProps) {
  function handleChange(next: DatePickerValue) {
    onValueChange(typeof next === 'string' ? next : null);
  }

  return (
    <UiDatePicker value={value} onValueChange={handleChange} disabled={disabled}>
      <div
        className="flex items-center gap-1.5"
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
      >
        <DatePickerInput
          aria-label={ariaLabel}
          placeholder={placeholder}
          className="h-9 w-full rounded-[5px] border border-border-strong bg-background px-3 font-mono text-sm text-foreground placeholder:text-muted/60 transition focus-visible:border-warning focus-visible:outline-none data-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-45"
        />
        <DatePickerTrigger
          aria-label="Open calendar"
          className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-border-strong bg-background text-muted transition hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning disabled:pointer-events-none disabled:opacity-45"
        >
          <CalendarIcon className="size-4" aria-hidden="true" />
        </DatePickerTrigger>
      </div>
      <DatePickerContent
        side="bottom"
        align="end"
        sideOffset={6}
        className="z-50 w-72 rounded-[6px] border border-border-strong bg-surface p-3 text-foreground shadow-lg"
      >
        <div className="mb-2 flex items-center justify-between gap-1">
          <CalendarPrevious
            aria-label="Previous month"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-muted transition hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </CalendarPrevious>
          <CalendarHeading className="text-xs font-semibold text-foreground" />
          <CalendarNext
            aria-label="Next month"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-muted transition hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </CalendarNext>
        </div>
        <CalendarGrid className="w-full table-fixed border-separate border-spacing-1">
          <CalendarWeekdays>
            {(index) => (
              <CalendarWeekday
                key={index}
                index={index}
                className="pb-1 text-center font-mono text-[11px] font-medium text-muted"
              />
            )}
          </CalendarWeekdays>
          <CalendarWeeks>
            {(cell) => (
              <CalendarDay
                key={cell.date}
                value={cell.date}
                className="h-8 cursor-pointer rounded-[4px] p-0 text-center align-middle font-mono text-xs tabular-nums transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-warning data-outside:text-muted/40 data-today:border data-today:border-warning data-selected:bg-primary data-selected:font-semibold data-selected:text-primary-foreground"
              />
            )}
          </CalendarWeeks>
        </CalendarGrid>
      </DatePickerContent>
    </UiDatePicker>
  );
}
