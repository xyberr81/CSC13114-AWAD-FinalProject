import { DatePicker } from '~/components/ui/date-picker';
import { Field, FieldError, FieldLabel } from '~/components/ui/field';
import { TimePicker } from '~/components/ui/time-picker';
import { formatDeadlineRelative, getLocalTimeZoneLabel, toRfc3339Local } from '../shared/domain';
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

const DAY_MS = 86_400_000;

function relativeDeadline(
  value: string,
  now: number = Date.now(),
): { text: string; urgent: boolean } | null {
  const iso = toRfc3339Local(value);
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return null;
  return { text: formatDeadlineRelative(iso, now), urgent: target - now < DAY_MS };
}

export function DeadlinePicker({ value, onChange, error }: DeadlinePickerProps) {
  const { date, time } = splitLocalDateTime(value);
  const tzLabel = getLocalTimeZoneLabel();
  const relative = date ? relativeDeadline(value) : null;

  return (
    <div className="space-y-3">
      <Field name="deadline" invalid={Boolean(error)}>
        <FieldLabel className="text-[13px]!">Date</FieldLabel>
        <DatePicker
          value={date}
          onValueChange={(nextDate) => onChange(combineLocalDateTime(nextDate, time))}
        />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {DATE_PRESETS.map((preset) => {
            const active = date !== null && date === defaultDeadlineLocal(preset.days).slice(0, 10);
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(defaultDeadlineLocal(preset.days))}
                className={[
                  'inline-flex min-h-10 cursor-pointer items-center rounded-[4px] border px-2.5 font-mono text-[11px] transition sm:min-h-7 sm:px-2',
                  active
                    ? 'border-foreground bg-surface-muted font-medium text-foreground'
                    : 'border-border-strong bg-background text-muted hover:bg-surface-muted hover:text-foreground',
                ].join(' ')}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>

      <Field name="deadlineTime">
        <FieldLabel className="text-[13px]!">Time ({tzLabel})</FieldLabel>
        <TimePicker
          ariaLabel="Deadline time"
          value={time}
          onValueChange={(nextTime) => {
            if (!date) return;
            onChange(combineLocalDateTime(date, nextTime));
          }}
        />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {TIME_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={!date}
              aria-pressed={Boolean(date) && time === preset}
              onClick={() => {
                if (!date) return;
                onChange(combineLocalDateTime(date, preset));
              }}
              className={[
                'inline-flex min-h-10 cursor-pointer items-center rounded-[4px] border px-2.5 font-mono text-[11px] transition sm:min-h-7 sm:px-2',
                'disabled:cursor-not-allowed disabled:opacity-45',
                date && time === preset
                  ? 'border-foreground bg-surface-muted font-medium text-foreground'
                  : 'border-border-strong bg-background text-muted hover:bg-surface-muted hover:text-foreground',
              ].join(' ')}
            >
              {preset}
            </button>
          ))}
        </div>
      </Field>

      {relative ? (
        <p
          className={[
            'font-mono text-xs tabular-nums',
            relative.urgent ? 'text-warning' : 'text-muted',
          ].join(' ')}
        >
          {relative.text}
        </p>
      ) : null}
    </div>
  );
}
