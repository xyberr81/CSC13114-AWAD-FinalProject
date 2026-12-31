import type { UserRole } from '~/auth/session';
import type { BadgeTone } from '~/components/ui/badge';

export const ROLES: readonly UserRole[] = ['student', 'ta', 'admin'];

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  ta: 'TA',
  student: 'Student',
};

export const ROLE_TONE: Record<UserRole, BadgeTone> = {
  admin: 'warning',
  ta: 'primary',
  student: 'neutral',
};
