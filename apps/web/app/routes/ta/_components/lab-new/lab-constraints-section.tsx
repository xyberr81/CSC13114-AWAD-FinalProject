import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Textarea,
} from '~/components/ui/field';
import { NumberInput } from '~/components/ui/number-input';
import { LAB_LIMITS, nextConstraintCode } from './lab-authoring';
import { LABEL_CLASS, SECTION_TITLE_CLASS } from './lab-statement-section';

export interface ConstraintDraft {
  id: string;
  code: string;
  text: string;
  deduction: string;
}

export type ConstraintPatch = Partial<Omit<ConstraintDraft, 'id'>>;

interface LabConstraintsSectionProps {
  constraints: readonly ConstraintDraft[];
  fieldErrors: Readonly<Record<string, string>>;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onUpdate: (id: string, patch: ConstraintPatch) => void;
}

const ICON_BUTTON_CLASS = 'min-h-10 min-w-10 sm:min-h-8 sm:min-w-8';

export function LabConstraintsSection({
  constraints,
  fieldErrors,
  onAdd,
  onRemove,
  onMove,
  onUpdate,
}: LabConstraintsSectionProps) {
  const populatedCount = constraints.filter((c) => c.code.trim() && c.text.trim()).length;
  const nextSuggestedCode = nextConstraintCode(constraints.map((c) => c.code));

  return (
    <Card id="section-constraints" className="scroll-mt-20">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <CardTitle className={SECTION_TITLE_CLASS}>Constraints</CardTitle>
          <span className="font-mono text-xs text-muted tabular-nums">
            {populatedCount} / {LAB_LIMITS.constraintsMax}
          </span>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onAdd}
          disabled={constraints.length >= LAB_LIMITS.constraintsMax}
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add constraint
        </Button>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {fieldErrors.constraints ? (
          <p data-invalid="" tabIndex={-1} className="pb-3 text-xs font-medium text-danger">
            {fieldErrors.constraints}
          </p>
        ) : null}

        {constraints.map((item, idx) => {
          const codeErr = fieldErrors[`constraints/${idx}/code`];
          const textErr = fieldErrors[`constraints/${idx}/text`];
          const deductionErr = fieldErrors[`constraints/${idx}/deduction`];
          return (
            <div key={item.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-end gap-3">
                <Field
                  name={`constraints-${idx}-code`}
                  invalid={Boolean(codeErr)}
                  className="w-full sm:w-auto sm:min-w-40 sm:flex-1"
                >
                  <FieldLabel className={LABEL_CLASS}>Code</FieldLabel>
                  <Input
                    className="font-mono"
                    placeholder={idx === 0 ? 'NO_STD_SORT' : nextSuggestedCode}
                    value={item.code}
                    onValueChange={(value) => onUpdate(item.id, { code: value })}
                    required
                  />
                  {codeErr ? <FieldError>{codeErr}</FieldError> : null}
                </Field>

                <Field
                  name={`constraints-${idx}-deduction`}
                  invalid={Boolean(deductionErr)}
                  className="w-36"
                >
                  <FieldLabel className={LABEL_CLASS}>Deduction</FieldLabel>
                  <NumberInput
                    min={0}
                    max={10}
                    step={1}
                    value={item.deduction === '' ? null : Number(item.deduction)}
                    onValueChange={(value) =>
                      onUpdate(item.id, { deduction: value === null ? '' : String(value) })
                    }
                    required
                  />
                  {deductionErr ? <FieldError>{deductionErr}</FieldError> : null}
                </Field>

                <div className="ml-auto flex sm:ml-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={ICON_BUTTON_CLASS}
                    aria-label={`Move constraint ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => onMove(idx, -1)}
                  >
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={ICON_BUTTON_CLASS}
                    aria-label={`Move constraint ${idx + 1} down`}
                    disabled={idx === constraints.length - 1}
                    onClick={() => onMove(idx, 1)}
                  >
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={ICON_BUTTON_CLASS}
                    aria-label={`Remove constraint ${idx + 1}`}
                    disabled={constraints.length <= 1}
                    onClick={() => onRemove(item.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <Field name={`constraints-${idx}-text`} invalid={Boolean(textErr)}>
                <FieldLabel className={LABEL_CLASS}>Description</FieldLabel>
                <Textarea
                  placeholder="Do not call std::sort or std::stable_sort."
                  value={item.text}
                  onValueChange={(value) => onUpdate(item.id, { text: value })}
                  rows={2}
                  className="min-h-14 resize-none [field-sizing:content]"
                  required
                />
                {textErr ? (
                  <FieldError>{textErr}</FieldError>
                ) : (
                  <FieldDescription>
                    The automated reviewer reads this rule alongside the statement.
                  </FieldDescription>
                )}
              </Field>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
