// Stopgap until the API lists a student's own submissions: it misses those made elsewhere.
export interface RecentSubmission {
  id: number;
  createdAt: string;
}

const MAX_KEPT = 20;

function key(userId: number, labId: number): string {
  return `leetkob.submissions.${userId}.${labId}`;
}

export function readRecentSubmissions(userId: number, labId: number): RecentSubmission[] {
  try {
    const raw = window.localStorage.getItem(key(userId, labId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentSubmission =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as RecentSubmission).id === 'number' &&
        typeof (item as RecentSubmission).createdAt === 'string',
    );
  } catch {
    return [];
  }
}

export function rememberSubmission(userId: number, labId: number, item: RecentSubmission): void {
  const next = [item, ...readRecentSubmissions(userId, labId).filter((s) => s.id !== item.id)];
  try {
    window.localStorage.setItem(key(userId, labId), JSON.stringify(next.slice(0, MAX_KEPT)));
  } catch {
    // Storage full or blocked: the result page still works, the list just misses this one.
  }
}
