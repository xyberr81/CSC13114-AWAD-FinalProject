import { DatePicker } from '~/components/ui/date-picker';
import { Field, FieldError, FieldLabel } from '~/components/ui/field';
import { TimePicker } from '~/components/ui/time-picker';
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

function localTimeZoneLabel(): string {
  try {
    const part = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
      .formatToParts(new Date())
      .find((entry) => entry.type === 'timeZoneName')?.value;
    if (part) return part;
  } catch {
    // Fallback below.
  }
  const offsetMinutes = -new Date().getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const hours = Math.floor(Math.abs(offsetMinutes) / 60);
  const mins = Math.abs(offsetMinutes) % 60;
  return mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

export function DeadlinePicker({ value, onChange, error }: DeadlinePickerProps) {
  const { date, time } = splitLocalDateTime(value);
  const tzLabel = localTimeZoneLabel();

  return (
    <div className="space-y-3">
      <Field name="deadline" invalid={Boolean(error)}>
        <FieldLabel>Date</FieldLabel>
        <DatePicker
          value={date}
          onValueChange={(nextDate) => onChange(combineLocalDateTime(nextDate, time))}
        />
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
        <FieldLabel>Time ({tzLabel})</FieldLabel>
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
              onClick={() => {
                if (!date) return;
                onChange(combineLocalDateTime(date, preset));
              }}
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
      </Field>
    </div>
  );
}
