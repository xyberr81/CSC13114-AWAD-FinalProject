import { Moon, Sun } from 'lucide-react';
import { useTheme } from '~/theme';
import { Button } from './button';

/**
 * Icon-only theme control: one press switches between light and dark. The icon shows the theme a
 * press turns on (sun in dark mode, moon in light mode), and the accessible name says it in words.
 */
export function ThemeButton({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const Icon = next === 'light' ? Sun : Moon;

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      onClick={() => setTheme(next)}
      className={className}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
