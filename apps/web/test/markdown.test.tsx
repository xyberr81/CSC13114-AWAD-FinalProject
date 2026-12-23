import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MarkdownEditor } from '~/components/ui/markdown-editor';
import { applyMarkdownFormat } from '~/components/ui/markdown-format';
import { MarkdownView } from '~/components/ui/markdown-view';

describe('MarkdownView', () => {
  it('renders text with C++ angle brackets, ampersands and escapes as the author wrote them', () => {
    const { container } = render(
      <MarkdownView source={'Read a vector<int> & print a[i] * b[i] for x_1.'} />,
    );
    expect(container).toHaveTextContent('Read a vector<int> & print a[i] * b[i] for x_1.');
    expect(container.querySelector('int')).toBeNull();
  });

  it('shows raw HTML as literal text instead of rendering it', () => {
    const { container } = render(
      <MarkdownView source={'<script>alert(1)</script>\n\nok <img src=x onerror=alert(1)>'} />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('<script>alert(1)</script>');
    expect(container).toHaveTextContent('ok <img src=x onerror=alert(1)>');
  });

  it('renders every format the editor toolbar offers', () => {
    const { container } = render(
      <MarkdownView
        source={[
          '## Input',
          '',
          '**bold** and _italic_ and `code`',
          '',
          '- one',
          '- two',
          '',
          '1. first',
          '2. second',
          '',
          '> quoted',
          '',
          '```',
          'int main() {}',
          '```',
        ].join('\n')}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Input' })).toBeInTheDocument();
    expect(container.querySelector('strong')).toHaveTextContent('bold');
    expect(container.querySelector('em')).toHaveTextContent('italic');
    expect(container.querySelector('p code')).toHaveTextContent('code');
    expect(container.querySelector('ul')?.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('ol')?.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('blockquote')).toHaveTextContent('quoted');
    expect(container.querySelector('pre code')).toHaveTextContent('int main() {}');
  });

  it('drops javascript: link targets', () => {
    const { container } = render(<MarkdownView source={'[x](javascript:alert(1))'} />);
    expect(container.querySelector('a')?.getAttribute('href') ?? '').not.toMatch(/javascript/i);
  });
});

describe('applyMarkdownFormat', () => {
  it('wraps the selection for inline formats', () => {
    expect(applyMarkdownFormat('a word here', 2, 6, 'bold')).toEqual({
      value: 'a **word** here',
      selectionStart: 4,
      selectionEnd: 8,
    });
    expect(applyMarkdownFormat('a word', 2, 6, 'italic').value).toBe('a _word_');
    expect(applyMarkdownFormat('a word', 2, 6, 'code').value).toBe('a `word`');
  });

  it('prefixes every selected line for line formats', () => {
    expect(applyMarkdownFormat('one\ntwo', 1, 5, 'bulletList').value).toBe('- one\n- two');
    expect(applyMarkdownFormat('one\ntwo', 0, 7, 'orderedList').value).toBe('1. one\n2. two');
    expect(applyMarkdownFormat('one\ntwo', 4, 4, 'quote').value).toBe('one\n> two');
    expect(applyMarkdownFormat('Input', 2, 2, 'heading').value).toBe('## Input');
  });

  it('fences the selection for a code block', () => {
    expect(applyMarkdownFormat('x\nint a;\ny', 2, 8, 'codeBlock').value).toBe(
      'x\n```\nint a;\n```\ny',
    );
  });

  it('formats the first line when the cursor is at 0 and the text starts with a line break', () => {
    expect(applyMarkdownFormat('\nabc', 0, 0, 'heading')).toEqual({
      value: '## \nabc',
      selectionStart: 0,
      selectionEnd: 3,
    });
  });
});

function ControlledEditor({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <MarkdownEditor
      ariaLabel="Statement"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('MarkdownEditor', () => {
  it('emits exactly the characters the author typed', async () => {
    const user = userEvent.setup();
    let latest = '';
    render(<ControlledEditor onChange={(v) => (latest = v)} />);

    const box = screen.getByRole('textbox', { name: 'Statement' });
    await user.click(box);
    const text = 'Read vector<int> a; print a[i] * b[i] and x_1 & y > 0.';
    await user.paste(text);
    await user.type(box, ' <*_&>');

    expect(latest).toBe(`${text} <*_&>`);
    expect(box).toHaveValue(`${text} <*_&>`);
  });

  it('inserts raw Markdown from the toolbar', async () => {
    const user = userEvent.setup();
    let latest = '';
    render(<ControlledEditor onChange={(v) => (latest = v)} />);

    const box = screen.getByRole('textbox', { name: 'Statement' });
    await user.click(box);
    await user.paste('Input');
    await user.click(screen.getByRole('button', { name: 'Heading' }));
    expect(latest).toBe('## Input');
  });
});
