import type { ReactNode } from 'react';
import { cn } from './primitives';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  /** How many records it shows, in a small capsule after its name. */
  count?: number;
}

/** A row of choices to press, one on at a time, as capsules. On a phone the row scrolls sideways instead of wrapping. */
export function FilterChips<T extends string>({ label, value, onChange, options }: {
  /** The group's name, for screen readers: "Show". */
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly FilterOption<T>[];
}) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 gap-2 max-md:-mx-4 max-md:w-[calc(100%+2rem)] max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] md:flex-wrap">
      {options.map((o) => {
        const on = o.value === value;

        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition-colors duration-150',
              on ? 'bg-gold-tint text-gold-bright' : 'bg-ink/6 text-ink-2 hover:bg-ink/10 hover:text-ink',
            )}
          >
            {o.label}
            {o.count !== undefined && <span className={cn('rounded-full px-1.5 text-xs font-bold tabular-nums', on ? 'bg-gold text-gold-ink' : 'bg-ink/10 text-ink')}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * What stands over a register: the choices (`FilterChips`) at the left, and at the right what narrows it further, a
 * search or a list (`children`), or under them where there is no room for both. On a phone the search comes first, as wide as the screen, with the choices under it.
 */
export function FilterBar({ chips, children }: { chips: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex gap-3 max-md:flex-col-reverse md:flex-wrap md:items-start md:justify-between md:[&>:first-child]:flex-[1_1_180px]">
      {chips}
      {children && <div className="flex max-w-full shrink-0 flex-wrap gap-2 *:max-w-full max-md:*:w-full">{children}</div>}
    </div>
  );
}
