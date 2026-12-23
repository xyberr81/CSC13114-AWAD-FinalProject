import { Badge } from '~/components/ui/badge';
import { VERDICT_META, normalizeVerdict } from './domain';

export interface VerdictBadgeProps {
  verdict?: string | null;
  className?: string;
}

export function VerdictBadge({ verdict, className }: VerdictBadgeProps) {
  const kind = normalizeVerdict(verdict);
  const meta = VERDICT_META[kind];
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.label}
    </Badge>
  );
}
