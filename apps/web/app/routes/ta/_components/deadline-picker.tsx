import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger,
  type DatePickerValue,
} from '@ui-sdk/react/date-picker';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Field, FieldDescription, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { defaultDeadlineLocal } from './lab-authoring';

export interface DeadlinePickerProps {
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
}

const DATE_PRESETS = [
  { label: '+24h', days: 1 },
  { label: '+7d', days: 7 },
  { label: '+14d', days: 14 },
] as const;

const TIME_PRESETS = ['23:59', '18:00', '12:00'] as const;

function splitLocalDateTime(value: string): { date: string | null; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value.trim());
  if (!match) return { date: null, time: '23:59' };
  return { date: match[1]!, time: match[2]! };
}

function combineLocalDateTime(date: string | null, time: string): string {
  if (!date) return '';
  const cleanTime = /^\d{2}:\d{2}$/.test(time) ? time : '23:59';
  return `${date}T${cleanTime}`;
}

export function DeadlinePicker({ value, onChange, error }: DeadlinePickerProps) {
  const { date, time } = splitLocalDateTime(value);

  function handleDateChange(next: DatePickerValue) {
    const nextDate = typeof next === 'string' ? next : null;
    onChange(combineLocalDateTime(nextDate, time));
  }

  function handleTimeChange(nextTime: string) {
    if (!date) return;
    onChange(combineLocalDateTime(date, nextTime));
  }

  return (
    <div className="space-y-3">
      <Field name="deadline" invalid={Boolean(error)}>
        <FieldLabel>Deadline</FieldLabel>
        <DatePicker value={date} onValueChange={handleDateChange}>
          <div
            className="flex items-center gap-1.5"
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
          >
            <DatePickerInput
              placeholder="YYYY-MM-DD"
              className="h-9 w-full rounded-[5px] border border-border-strong bg-background px-3 font-mono text-sm text-foreground placeholder:text-muted/60 transition focus-visible:border-warning focus-visible:outline-none data-invalid:border-danger"
            />
            <DatePickerTrigger
              aria-label="Open calendar"
              className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-border-strong bg-background text-muted transition hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning"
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
        </DatePicker>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange(defaultDeadlineLocal(preset.days))}
              className="cursor-pointer rounded-[4px] border border-border-strong bg-background px-2 py-0.5 font-mono text-[11px] text-muted transition hover:bg-surface-muted hover:text-foreground"
            >
              {preset.label}
            </button>
          ))}
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>

      <Field name="deadlineTime">
        <FieldLabel>Time (local)</FieldLabel>
        <Input
          type="time"
          aria-label="Deadline time"
          value={time}
          onValueChange={handleTimeChange}
          className="font-mono"
        />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {TIME_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleTimeChange(preset)}
              className={[
                'cursor-pointer rounded-[4px] border px-2 py-0.5 font-mono text-[11px] transition',
                time === preset
                  ? 'border-foreground bg-surface-muted font-medium text-foreground'
                  : 'border-border-strong bg-background text-muted hover:bg-surface-muted hover:text-foreground',
              ].join(' ')}
            >
              {preset}
            </button>
          ))}
        </div>
        <FieldDescription>Sent as RFC 3339 with your local timezone offset.</FieldDescription>
      </Field>
    </div>
  );
}
