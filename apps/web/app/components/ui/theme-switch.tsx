import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Moon } from 'lucide-react';
import { useTheme } from '~/theme';

/** Header control: on = dark theme, off = light. The label stays the same in both states. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useTheme();

  return (
    <label
      className={[
        'inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted select-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Moon className="size-3.5" aria-hidden="true" />
      <span>Dark mode</span>
      <Switch
        checked={theme === 'dark'}
        onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
        className={[
          'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors',
          'border-border-strong bg-surface-muted data-checked:border-foreground data-checked:bg-foreground',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning',
        ].join(' ')}
      >
        <SwitchThumb className="block size-3.5 translate-x-0.5 rounded-full bg-muted transition-transform data-checked:translate-x-[18px] data-checked:bg-background" />
      </Switch>
    </label>
  );
}
