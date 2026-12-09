import { Link } from 'react-router';
import { Card, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { PageHeader } from '~/components/ui/page-header';

const PAGES = [
  {
    to: '/mock/lab',
    title: 'TA · Lab overview',
    text: 'Submissions table, review queue progress, Publish gate.',
  },
  {
    to: '/mock/review',
    title: 'TA · Submission review',
    text: 'Source with flagged lines, verdicts, decision dialog.',
  },
  {
    to: '/mock/student',
    title: 'Student · Published result',
    text: 'Score and deductions after Publish.',
  },
  { to: '/mock/states', title: 'States', text: 'Empty, loading, error, and form validation.' },
];

export default function MockIndex() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mock pages"
        description="Static data, real UI primitives. For design review only."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {PAGES.map((p) => (
          <Link key={p.to} to={p.to} className="group">
            <Card className="h-full transition group-hover:border-border-strong">
              <CardHeader>
                <CardTitle>{p.title}</CardTitle>
                <CardDescription>{p.text}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
