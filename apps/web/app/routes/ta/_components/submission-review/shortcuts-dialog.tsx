import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '~/components/ui/dialog';

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['j', '↓'], label: 'Next verdict' },
  { keys: ['k', '↑'], label: 'Previous verdict' },
  { keys: ['p'], label: 'Mark the selected undecided verdict as pass' },
  { keys: ['v'], label: 'Record a violation for the selected undecided verdict' },
  { keys: ['['], label: 'Previous submission in queue' },
  { keys: [']'], label: 'Next submission in queue' },
  { keys: ['n'], label: 'Next undecided submission' },
  { keys: ['Click'], label: 'Select an evidence line by its number' },
  { keys: ['Shift', 'Click'], label: 'Select a range of evidence lines' },
  { keys: ['Esc'], label: 'Clear selected lines' },
  { keys: ['?'], label: 'Show or hide this list' },
];

export interface ShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShortcutsDialog({ open, onOpenChange }: ShortcutsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Shortcuts pause while you type in a field.</DialogDescription>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.label} className="contents">
              <dt className="flex gap-1">
                {shortcut.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded-[4px] border border-border-strong bg-background px-1.5 font-mono text-xs text-foreground"
                  >
                    {key}
                  </kbd>
                ))}
              </dt>
              <dd className="text-muted">{shortcut.label}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
