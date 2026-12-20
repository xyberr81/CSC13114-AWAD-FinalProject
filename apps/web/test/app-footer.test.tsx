import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppFooter } from '~/components/app-footer';

describe('AppFooter', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('shows the short hash of the commit the page was built from, the full one on hover', () => {
    const commit = '6a421fa0c1d2e3f405162738495a6b7c8d9e0f11';
    vi.stubEnv('VITE_COMMIT_SHA', commit);
    render(<AppFooter />);
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Version 6a421fa');
    expect(screen.getByText('6a421fa')).toHaveAttribute('title', commit);
  });

  it('says dev in a build without a commit', () => {
    vi.stubEnv('VITE_COMMIT_SHA', '');
    render(<AppFooter />);
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Version dev');
  });
});
