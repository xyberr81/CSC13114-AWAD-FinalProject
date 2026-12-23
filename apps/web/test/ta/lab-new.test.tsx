import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  labDraftStorageKey,
  type LabDraftValues,
  type StoredLabDraft,
} from '~/routes/ta/_components/lab-new/lab-authoring';
import TaLabNewPage from '~/routes/ta/lab-new';
import { server } from '../setup';

const DRAFT_KEY = labDraftStorageKey('10');

function renderLabNew() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: '/ta/classes/:classId', element: <div>Class Page</div> },
      { path: '/ta/classes/:classId/labs/new', element: <TaLabNewPage /> },
      { path: '/ta/labs/:labId', element: <div>Lab Detail Landing</div> },
    ],
    { initialEntries: ['/ta/classes/10/labs/new'] },
  );
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router };
}

function testsCard() {
  return within(document.getElementById('section-tests')!);
}

function textFile(name: string, content: string) {
  const file = new File([content], name, { type: 'text/plain' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) });
  return file;
}

function storeDraft(values: Partial<LabDraftValues>, savedAt = new Date(2026, 11, 16, 9, 5)) {
  const stored: StoredLabDraft = {
    savedAt: savedAt.getTime(),
    values: {
      title: 'Saved lab',
      statement: 'Saved statement.',
      deadline: '2099-12-20T23:59',
      timeLimitMs: 1000,
      memoryLimitMb: 256,
      constraints: [{ code: 'C1', text: 'No std::sort.', deduction: '2' }],
      tests: [{ input: '1\n', expectedOutput: '1\n' }],
      ...values,
    },
  };
  window.localStorage.setItem(DRAFT_KEY, JSON.stringify(stored));
}

async function restoreStoredDraft(user: ReturnType<typeof userEvent.setup>) {
  renderLabNew();
  expect(await screen.findByText('Restore unsaved draft from 09:05?')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Restore' }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TaLabNewPage client validation', () => {
  it('reports every broken field at once without calling the API and focuses the first one', async () => {
    const user = userEvent.setup();
    let requests = 0;
    server.use(
      http.post('*/v1/classes/10/labs', () => {
        requests += 1;
        return HttpResponse.json({ id: 1 }, { status: 201 });
      }),
    );

    renderLabNew();
    await user.click(await screen.findByRole('button', { name: 'Create lab' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Validation failed');
    // title, statement, constraints/0/code, constraints/0/text
    expect(screen.getByText('4 fields need attention')).toBeInTheDocument();
    expect(screen.getByText('Enter a title.')).toBeInTheDocument();
    expect(screen.getByText('Write a problem statement.')).toBeInTheDocument();
    expect(screen.getByText('Enter a code.')).toBeInTheDocument();
    expect(screen.getByText('Describe the rule.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveFocus());
    expect(requests).toBe(0);

    await user.type(screen.getByLabelText('Title'), 'Lab 9');
    expect(screen.queryByText('Enter a title.')).not.toBeInTheDocument();
    expect(screen.getByText('3 fields need attention')).toBeInTheDocument();
  });

  it('flags a case-insensitive duplicate constraint code on the later occurrence', async () => {
    const user = userEvent.setup();
    renderLabNew();

    await user.click(await screen.findByRole('button', { name: /Add constraint/i }));
    const codeInputs = screen.getAllByLabelText('Code');
    await user.type(codeInputs[0]!, 'dup');
    await user.type(codeInputs[1]!, 'DUP');
    await user.click(screen.getByRole('button', { name: 'Create lab' }));

    expect(await screen.findAllByText('Duplicate constraint code.')).toHaveLength(1);
    expect(codeInputs[1]).toHaveAttribute('aria-invalid', 'true');
    expect(codeInputs[0]).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('submits with Ctrl+Enter, then clears the saved draft', async () => {
    const user = userEvent.setup();
    let submitted: Record<string, unknown> | null = null;
    server.use(
      http.post('*/v1/classes/10/labs', async ({ request }) => {
        submitted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ id: 77 }, { status: 201 });
      }),
    );
    storeDraft({});

    await restoreStoredDraft(user);
    expect(screen.getByLabelText('Title')).toHaveValue('Saved lab');

    await user.click(screen.getByLabelText('Title'));
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(await screen.findByText('Lab Detail Landing')).toBeInTheDocument();
    expect(submitted).toMatchObject({
      title: 'Saved lab',
      statement: 'Saved statement.',
      constraints: [{ code: 'C1', text: 'No std::sort.', deduction: 2 }],
    });
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
  });
});

describe('TaLabNewPage drafts', () => {
  it('autosaves the form to localStorage for the class', async () => {
    const user = userEvent.setup();
    renderLabNew();

    await user.type(await screen.findByLabelText('Title'), 'Autosaved');

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        expect(raw).not.toBeNull();
        expect((JSON.parse(raw!) as StoredLabDraft).values.title).toBe('Autosaved');
      },
      { timeout: 2000 },
    );
  });

  it('discards a saved draft from the banner', async () => {
    const user = userEvent.setup();
    storeDraft({});
    renderLabNew();

    await user.click(await screen.findByRole('button', { name: 'Discard' }));

    expect(screen.queryByText(/Restore unsaved draft/)).not.toBeInTheDocument();
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(screen.getByLabelText('Title')).toHaveValue('');
  });

  it('autosaves new typing even while the Restore banner is open', async () => {
    const user = userEvent.setup();
    storeDraft({ title: 'Old draft' });
    renderLabNew();

    expect(await screen.findByText(/Restore unsaved draft/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Title'), 'Fresh lab');

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        expect(raw).not.toBeNull();
        expect((JSON.parse(raw!) as StoredLabDraft).values.title).toBe('Fresh lab');
      },
      { timeout: 2000 },
    );
    expect(screen.queryByText(/Restore unsaved draft/)).not.toBeInTheDocument();
  });

  it('withdraws the Restore offer on the first keystroke, so Restore cannot replace new typing', async () => {
    const user = userEvent.setup();
    storeDraft({ title: 'Old draft' });
    renderLabNew();

    expect(await screen.findByText(/Restore unsaved draft/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Title'), 'F');

    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('F');
  });

  it('asks before leaving a dirty form through Cancel and stays when declined', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { router } = renderLabNew();

    await user.type(await screen.findByLabelText('Title'), 'Unsaved');
    await user.click(screen.getByRole('link', { name: 'Cancel' }));

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe('/ta/classes/10/labs/new');

    confirmSpy.mockReturnValue(true);
    await user.click(screen.getByRole('link', { name: 'Cancel' }));
    expect(await screen.findByText('Class Page')).toBeInTheDocument();
  });

  it('leaves a clean form through Cancel without asking', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderLabNew();

    await user.click(await screen.findByRole('link', { name: 'Cancel' }));

    expect(await screen.findByText('Class Page')).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});

describe('TaLabNewPage tests and payload', () => {
  it('shows the test cap, disables Add test case at 100, and collapses/expands all', async () => {
    const user = userEvent.setup();
    storeDraft({
      tests: Array.from({ length: 100 }, (_, i) => ({
        input: `${i}\n`,
        expectedOutput: `${i}\n`,
      })),
    });

    await restoreStoredDraft(user);

    expect(testsCard().getByText('100 / 100')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add test case/i })).toBeDisabled();
    expect(screen.queryByLabelText('Input #1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByLabelText('Input #1')).toHaveValue('0\n');
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByLabelText('Input #1')).not.toBeInTheDocument();

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Remove all' }));
    expect(testsCard().getByText('1 / 100')).toBeInTheDocument();
    expect(screen.getByLabelText('Input #1')).toHaveValue('');
  });

  it('shows per-test metadata and whitespace warnings on expected output', async () => {
    const user = userEvent.setup();
    storeDraft({ tests: [{ input: '3\n3 1 2\n', expectedOutput: '1 2 3 ' }] });

    await restoreStoredDraft(user);

    expect(screen.getByText('in 2 lines · 8 B · out 1 line · 6 B')).toBeInTheDocument();
    expect(screen.getByText('Output: trailing space on line 1')).toBeInTheDocument();
  });

  it('copies a test into the statement as an example visible in the student preview', async () => {
    const user = userEvent.setup();
    storeDraft({ tests: [{ input: '3\n3 1 2\n', expectedOutput: '1 2 3\n' }] });

    await restoreStoredDraft(user);
    await user.click(screen.getByRole('button', { name: 'Copy as example (test 1)' }));
    await user.click(screen.getByRole('tab', { name: 'Preview as student' }));

    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Saved lab')).toBeInTheDocument();
    expect(within(panel).getByText('Example 1')).toBeInTheDocument();
    expect(
      within(panel).getByText('3 3 1 2', { normalizer: (t) => t.replace(/\s+/g, ' ') }),
    ).toBeInTheDocument();
    expect(within(panel).getByText('No std::sort.')).toBeInTheDocument();
    expect(within(panel).getByText('C1')).toBeInTheDocument();
  });

  it('meters the payload and blocks submit above 8 MiB', async () => {
    const user = userEvent.setup();
    renderLabNew();
    expect(await screen.findByText(/KB \/ 8 MiB/)).toBeInTheDocument();

    const big = 'x'.repeat(2.2 * 1024 * 1024);
    await user.upload(
      screen.getByLabelText('Import .in and .out test files'),
      ['1', '2', '3', '4'].flatMap((n) => [textFile(`${n}.in`, big), textFile(`${n}.out`, '')]),
    );

    expect(await screen.findByText('8.80 MiB / 8 MiB')).toHaveClass('text-danger');
    expect(screen.getByText(/over the 8 MiB request limit/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create lab' })).toBeDisabled();
  });

  it('says why a keyboard submit above 8 MiB was not sent', async () => {
    const user = userEvent.setup();
    let requests = 0;
    server.use(
      http.post('*/v1/classes/10/labs', () => {
        requests += 1;
        return HttpResponse.json({ id: 1 }, { status: 201 });
      }),
    );
    storeDraft({});
    await restoreStoredDraft(user);

    const big = 'x'.repeat(2.2 * 1024 * 1024);
    await user.upload(
      screen.getByLabelText('Import .in and .out test files'),
      ['1', '2', '3', '4'].flatMap((n) => [textFile(`${n}.in`, big), textFile(`${n}.out`, '')]),
    );
    expect(await screen.findByText(/MiB \/ 8 MiB/)).toHaveClass('text-danger');

    await user.click(screen.getByLabelText('Title'));
    await user.keyboard('{Control>}{Enter}{/Control}');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lab not created/);
    expect(alert).toHaveTextContent(/8 MiB request limit/);
    expect(requests).toBe(0);
  });

  it('imports a folder pick with .ans outputs and appends or replaces existing tests', async () => {
    const user = userEvent.setup();
    storeDraft({ tests: [{ input: 'keep\n', expectedOutput: 'keep\n' }] });
    await restoreStoredDraft(user);

    const folderInput = screen.getByLabelText('Import a folder of test files');
    await user.upload(folderInput, [
      textFile('01.in', 'a\n'),
      textFile('01.ans', 'A\n'),
      textFile('02.in', 'b\n'),
    ]);
    expect(await screen.findByText(/Imported/)).toHaveTextContent(
      /Imported 1 test pair\.\s*Unmatched: 02\.in/,
    );
    expect(testsCard().getByText('2 / 100')).toBeInTheDocument();
    expect(screen.getByLabelText('Input #1')).toHaveValue('keep\n');

    await user.click(screen.getByRole('radio', { name: 'Replace' }));
    await user.upload(screen.getByLabelText('Import .in and .out test files'), [
      textFile('input05.txt', 'c\n'),
      textFile('output05.txt', 'C\n'),
    ]);
    expect(await screen.findByText(/Replaced tests with/)).toBeInTheDocument();
    expect(testsCard().getByText('1 / 100')).toBeInTheDocument();
    expect(screen.getByLabelText('Input #1')).toHaveValue('c\n');
  });
});

describe('TaLabNewPage constraints and deadline', () => {
  it('reorders constraints with the up/down buttons', async () => {
    const user = userEvent.setup();
    storeDraft({
      constraints: [
        { code: 'FIRST', text: 'a', deduction: '1' },
        { code: 'SECOND', text: 'b', deduction: '1' },
      ],
    });
    await restoreStoredDraft(user);

    expect(screen.getByRole('button', { name: 'Move constraint 1 up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move constraint 1 down' }));

    const codes = screen.getAllByLabelText('Code').map((el) => (el as HTMLInputElement).value);
    expect(codes).toEqual(['SECOND', 'FIRST']);
    expect(
      screen.getAllByText('The automated reviewer reads this rule alongside the statement.'),
    ).toHaveLength(2);
  });

  it('shows the relative deadline under the picker', async () => {
    renderLabNew();
    expect((await screen.findAllByText('due in 7d')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: '18:00' })).toBeEnabled();
  });

  it('disables time presets while no date is selected', async () => {
    const user = userEvent.setup();
    storeDraft({ deadline: '' });
    await restoreStoredDraft(user);

    expect(screen.getByRole('button', { name: '18:00' })).toBeDisabled();
    expect(screen.queryByText(/^due in/)).not.toBeInTheDocument();
  });

  it('jumps to a section from the summary', async () => {
    renderLabNew();
    const scroll = vi.fn();
    const section = await screen.findByRole('heading', { name: 'Test cases' });
    section.closest<HTMLElement>('#section-tests')!.scrollIntoView = scroll;

    const link = screen.getByRole('link', { name: /Test cases/ });
    expect(link).toHaveAttribute('href', '#section-tests');
    fireEvent.click(link);
    expect(scroll).toHaveBeenCalled();
  });
});
