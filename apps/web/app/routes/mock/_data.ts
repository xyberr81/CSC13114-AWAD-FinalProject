// Mock data for design review only. Not wired to the API.
export type Verdict = 'pass' | 'violation' | 'unsure';

export const LAB = {
  id: 7,
  classCode: 'CSC10004',
  className: 'Data Structures & Algorithms',
  title: 'Lab 3 — Sorting by hand',
  dueAt: '2026-12-12 23:59',
  publishedAt: null as string | null,
  constraints: [
    { code: 'NO_STD_SORT', text: 'Do not call std::sort or std::stable_sort.' },
    { code: 'NO_VECTOR', text: 'Use raw arrays; std::vector is not allowed.' },
    { code: 'RECURSIVE_MERGE', text: 'mergeSort must be recursive.' },
  ],
};

export interface SubmissionRow {
  id: number;
  student: string;
  submittedAt: string;
  verdicts: Record<string, Verdict>;
  decided: boolean;
}

export const SUBMISSIONS: SubmissionRow[] = [
  {
    id: 1042,
    student: '22127001',
    submittedAt: '12-10 21:14',
    verdicts: { NO_STD_SORT: 'violation', NO_VECTOR: 'pass', RECURSIVE_MERGE: 'pass' },
    decided: false,
  },
  {
    id: 1043,
    student: '22127014',
    submittedAt: '12-10 22:02',
    verdicts: { NO_STD_SORT: 'pass', NO_VECTOR: 'unsure', RECURSIVE_MERGE: 'pass' },
    decided: false,
  },
  {
    id: 1047,
    student: '22127033',
    submittedAt: '12-11 08:40',
    verdicts: { NO_STD_SORT: 'pass', NO_VECTOR: 'pass', RECURSIVE_MERGE: 'pass' },
    decided: true,
  },
  {
    id: 1051,
    student: '22127058',
    submittedAt: '12-11 13:19',
    verdicts: { NO_STD_SORT: 'pass', NO_VECTOR: 'violation', RECURSIVE_MERGE: 'violation' },
    decided: true,
  },
  {
    id: 1055,
    student: '22127090',
    submittedAt: '12-11 19:55',
    verdicts: { NO_STD_SORT: 'pass', NO_VECTOR: 'pass', RECURSIVE_MERGE: 'unsure' },
    decided: false,
  },
  {
    id: 1060,
    student: '22127112',
    submittedAt: '12-12 23:41',
    verdicts: { NO_STD_SORT: 'pass', NO_VECTOR: 'pass', RECURSIVE_MERGE: 'pass' },
    decided: false,
  },
];

export const SOURCE = `#include <iostream>
#include <algorithm>
using namespace std;

void merge(int a[], int l, int m, int r) {
    int tmp[1000];
    int i = l, j = m + 1, k = 0;
    while (i <= m && j <= r)
        tmp[k++] = a[i] <= a[j] ? a[i++] : a[j++];
    while (i <= m) tmp[k++] = a[i++];
    while (j <= r) tmp[k++] = a[j++];
    for (int t = 0; t < k; t++) a[l + t] = tmp[t];
}

void mergeSort(int a[], int l, int r) {
    if (r - l < 16) { sort(a + l, a + r + 1); return; }
    int m = (l + r) / 2;
    mergeSort(a, l, m);
    mergeSort(a, m + 1, r);
    merge(a, l, m, r);
}

int main() {
    int n; cin >> n;
    int a[1000];
    for (int i = 0; i < n; i++) cin >> a[i];
    mergeSort(a, 0, n - 1);
    for (int i = 0; i < n; i++) cout << a[i] << ' ';
}`;

export const REVIEW = [
  {
    code: 'NO_STD_SORT',
    verdict: 'violation' as Verdict,
    source: 'rule',
    lines: [16],
    evidence: 'Calls std::sort on small ranges inside mergeSort (insertion cutoff).',
  },
  {
    code: 'NO_VECTOR',
    verdict: 'pass' as Verdict,
    source: 'rule',
    lines: [],
    evidence: 'No std::vector type or include found.',
  },
  {
    code: 'RECURSIVE_MERGE',
    verdict: 'unsure' as Verdict,
    source: 'model',
    lines: [15, 18, 19],
    evidence:
      'mergeSort recurses, but small ranges are delegated to a library call — the model could not tell if the lab intends that to count.',
  },
];
