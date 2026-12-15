import { Badge, type BadgeTone } from '~/components/ui/badge';
import type { Verdict } from './_data';

const TONE: Record<Verdict, BadgeTone> = {
  pass: 'success',
  violation: 'danger',
  unsure: 'warning',
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <Badge tone={TONE[verdict]} className="font-mono">
      {verdict}
    </Badge>
  );
}
