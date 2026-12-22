/** The commit this page was built from: deploy.sh sets VITE_COMMIT_SHA before the build. */
export function AppFooter() {
  const commit = import.meta.env.VITE_COMMIT_SHA as string | undefined;

  return (
    <footer className="mx-auto max-w-6xl px-4 pb-6 text-xs text-muted sm:px-6">
      Version{' '}
      <span className="font-mono" title={commit || undefined}>
        {commit ? commit.slice(0, 7) : 'dev'}
      </span>
    </footer>
  );
}
