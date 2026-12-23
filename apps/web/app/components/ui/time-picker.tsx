import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';
import { Clock } from 'lucide-react';
import { useState } from 'react';
import { Input } from './field';

export interface TimePickerProps {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '59'];

function parseTime(raw: string): { hour: string; minute: string } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const h = Number.parseInt(match[1]!, 10);
  const m = Number.parseInt(match[2]!, 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { hour: String(h).padStart(2, '0'), minute: String(m).padStart(2, '0') };
}

export function TimePicker({
  value,
  onValueChange,
  disabled = false,
  ariaLabel = 'Time',
  placeholder = '23:59',
}: TimePickerProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = parseTime(value) ?? { hour: '23', minute: '59' };
  const displayValue = draft ?? value;

  function commitDraft(raw: string) {
    const next = parseTime(raw);
    if (next) {
      onValueChange(`${next.hour}:${next.minute}`);
    }
    setDraft(null);
  }

  return (
    <Popover>
      <div
        className="flex h-9 w-full items-center overflow-hidden rounded-[5px] border border-border-strong bg-background transition focus-within:border-warning"
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (draft !== null) commitDraft(draft);
          }
        }}
      >
        <Input
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          placeholder={placeholder}
          disabled={disabled}
          value={displayValue}
          onValueChange={(next) => {
            setDraft(next);
            const valid = parseTime(next);
            if (valid) onValueChange(`${valid.hour}:${valid.minute}`);
          }}
          onBlur={() => {
            if (draft !== null) commitDraft(draft);
          }}
          className="h-full min-w-0 flex-1 border-0 bg-transparent px-3 font-mono tabular-nums focus-visible:border-transparent"
        />
        <PopoverTrigger
          aria-label="Open time picker"
          disabled={disabled}
          className="mr-0.5 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-muted transition hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning disabled:pointer-events-none disabled:opacity-45"
        >
          <Clock className="size-4" aria-hidden="true" />
        </PopoverTrigger>
      </div>

      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        className="z-50 w-52 rounded-[6px] border border-border-strong bg-surface p-3 text-foreground shadow-lg"
      >
        <PopoverTitle className="mb-2 text-xs font-semibold text-foreground">
          Select time
        </PopoverTitle>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="mb-1 text-center font-mono text-[11px] text-muted">Hour</p>
            <div className="max-h-48 space-y-0.5 overflow-y-auto pr-1">
              {HOURS.map((hour) => {
                const selected = hour === parsed.hour;
                return (
                  <button
                    key={hour}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setDraft(null);
                      onValueChange(`${hour}:${parsed.minute}`);
                    }}
                    className={[
                      'w-full cursor-pointer rounded-[4px] py-1 font-mono text-xs tabular-nums transition focus-visible:outline-2 focus-visible:outline-warning',
                      selected
                        ? 'bg-primary font-semibold text-primary-foreground'
                        : 'text-foreground hover:bg-surface-muted',
                    ].join(' ')}
                  >
                    {hour}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1 text-center font-mono text-[11px] text-muted">Min</p>
            <div className="max-h-48 space-y-0.5 overflow-y-auto pr-1">
              {MINUTES.map((minute) => {
                const selected = minute === parsed.minute;
                return (
                  <button
                    key={minute}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setDraft(null);
                      onValueChange(`${parsed.hour}:${minute}`);
                    }}
                    className={[
                      'w-full cursor-pointer rounded-[4px] py-1 font-mono text-xs tabular-nums transition focus-visible:outline-2 focus-visible:outline-warning',
                      selected
                        ? 'bg-primary font-semibold text-primary-foreground'
                        : 'text-foreground hover:bg-surface-muted',
                    ].join(' ')}
                  >
                    {minute}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
