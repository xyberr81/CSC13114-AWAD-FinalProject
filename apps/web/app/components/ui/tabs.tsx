import {
  Tabs as UiTabs,
  TabsList as UiTabsList,
  TabsPanel as UiTabsPanel,
  TabsTab as UiTabsTab,
} from '@ui-sdk/react/tabs';
import type { ComponentProps } from 'react';

export const Tabs = UiTabs;

export function TabsList({ className = '', ...props }: ComponentProps<typeof UiTabsList>) {
  return (
    <UiTabsList
      {...props}
      className={['inline-flex items-center gap-1 border-b border-border', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function TabsTab({ className = '', ...props }: ComponentProps<typeof UiTabsTab>) {
  return (
    <UiTabsTab
      {...props}
      className={[
        'cursor-pointer border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted transition',
        'hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning',
        'data-selected:border-foreground data-selected:text-foreground',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function TabsPanel({ className = '', ...props }: ComponentProps<typeof UiTabsPanel>) {
  return <UiTabsPanel {...props} className={['pt-4', className].filter(Boolean).join(' ')} />;
}
