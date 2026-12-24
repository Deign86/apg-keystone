import { Menu } from '@base-ui/react/menu';
import { ChevronDown } from 'lucide-react';
import { cn, Button } from './primitives';
import type { RowAction } from './register';

/** What a menu lists once it is open. */
export function MenuList({ actions }: { actions: RowAction[] }) {
  return (
    <Menu.Portal>
      <Menu.Positioner sideOffset={4} align="end" className="z-70 outline-none">
        <Menu.Popup className="max-h-[var(--available-height)] min-w-48 overflow-y-auto overscroll-contain rounded-control border border-line-bright bg-surface-2 p-1 shadow-[0_16px_48px_rgb(0_0_0/0.55)] outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-1 data-[starting-style]:opacity-0" // taste-skill-ignore: a menu is a real overlay
        >
          {actions.map((a) => (
            <Menu.Item
              key={a.label}
              disabled={a.disabled}
              onClick={a.onSelect}
              className={cn(
                'flex cursor-default items-center rounded-[4px] px-2.5 py-1.5 text-[13px] outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-gold-tint',
                a.danger ? 'text-bad' : 'text-ink data-[highlighted]:text-gold-bright',
              )}
            >
              {a.label}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

/** A button that opens a menu of actions of one kind: "New", then what to make. */
export function MenuButton({ label, actions, kind }: { label: string; actions: RowAction[]; kind?: 'primary' | 'secondary' }) {
  return (
    <Menu.Root>
      <Menu.Trigger render={<Button kind={kind} />}>
        {label}
        <ChevronDown size={15} aria-hidden="true" className="-mr-1" />
      </Menu.Trigger>
      <MenuList actions={actions} />
    </Menu.Root>
  );
}
