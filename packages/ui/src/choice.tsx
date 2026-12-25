import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import type { ReactNode } from 'react';
import { cn } from './primitives';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  /** Shown over the name: what it looks like, for a choice better seen than read. */
  picture?: ReactNode;
}

/** A few choices, one of them picked, all on view: side by side on one bar, or each under its picture. More than five or so is a SelectInput. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly ChoiceOption<T>[]; onChange: (value: T) => void }) {
  const pictures = options.some((o) => o.picture);

  return (
    <RadioGroup<T>
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v)}
      className={pictures ? 'grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3' : 'inline-flex max-w-full flex-wrap gap-0.5 rounded-control bg-surface-2 p-1'}
    >
      {options.map((o) => (
        <Radio.Root
          key={o.value}
          value={o.value}
          aria-label={o.label}
          className={cn(
            'cursor-pointer text-[13px] font-medium',
            o.picture
              ? 'group flex flex-col gap-2 rounded-control text-ink focus-visible:outline-offset-4 data-[checked]:font-semibold'
              : 'grid min-h-8 place-items-center rounded-[6px] px-3 text-ink-2 hover:text-ink data-[checked]:bg-gold data-[checked]:font-semibold data-[checked]:text-gold-ink',
          )}
        >
          {o.picture && <span aria-hidden="true" className="relative block h-24 w-full overflow-hidden rounded-control outline-1 outline-line-bright group-data-[checked]:outline-3 group-data-[checked]:outline-gold">{o.picture}</span>}
          <span aria-hidden="true">{o.label}</span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
