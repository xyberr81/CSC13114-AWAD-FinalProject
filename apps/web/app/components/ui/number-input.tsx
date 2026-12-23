import {
  NumberInput as UiNumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input';
import { Minus, Plus } from 'lucide-react';

export interface NumberInputProps {
  value: number | null;
  onValueChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  required?: boolean;
  ariaLabel?: string;
}

const NO_GROUPING: Intl.NumberFormatOptions = { useGrouping: false };

export function NumberInput({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  disabled = false,
  required = false,
  ariaLabel,
}: NumberInputProps) {
  return (
    <UiNumberInput
      value={value}
      onValueChange={(next) => onValueChange(next)}
      min={min}
      max={max}
      step={step}
      format={NO_GROUPING}
      disabled={disabled}
      required={required}
    >
      <NumberInputGroup
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
        className="flex h-9 w-full items-center overflow-hidden rounded-[5px] border border-border-strong bg-background transition focus-within:border-warning data-invalid:border-danger"
      >
        <NumberInputDecrement
          aria-label="Decrease"
          className="inline-flex h-full w-7 shrink-0 cursor-pointer items-center justify-center border-r border-border text-muted transition hover:bg-surface-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
        >
          <Minus className="size-3" aria-hidden="true" />
        </NumberInputDecrement>
        <NumberInputControl
          aria-label={ariaLabel}
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-sm text-foreground tabular-nums focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
        />
        <NumberInputIncrement
          aria-label="Increase"
          className="inline-flex h-full w-7 shrink-0 cursor-pointer items-center justify-center border-l border-border text-muted transition hover:bg-surface-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
        >
          <Plus className="size-3" aria-hidden="true" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </UiNumberInput>
  );
}
