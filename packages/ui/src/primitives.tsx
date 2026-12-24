import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { forwardRef, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

// ---------- buttons ----------

const BUTTON = {
  primary: 'bg-gold text-gold-ink hover:bg-gold-bright border-transparent',
  secondary: 'bg-input text-gold-bright border-line-bright hover:border-gold hover:bg-surface-2',
  quiet: 'bg-transparent text-ink-2 border-transparent hover:bg-surface-2 hover:text-gold-bright',
  danger: 'bg-transparent text-bad border-bad/50 hover:bg-bad-soft',
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: keyof typeof BUTTON;
  size?: 'md' | 'sm';
}

/** Flat buttons: one gold primary per screen, outlined secondary, quiet and danger. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { kind = 'secondary', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-control border font-semibold whitespace-nowrap select-none',
        'transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97]',
        'disabled:pointer-events-none disabled:opacity-40',
        size === 'md' ? 'h-9 px-3.5 text-[13px]' : 'h-7 px-2.5 text-[13px]',
        BUTTON[kind],
        className,
      )}
      {...rest}
    />
  );
});

// ---------- type pieces ----------

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('eyebrow m-0', className)}>{children}</p>;
}

/** The gold heading inside a card ("Voucher register"). */
export function SectionLabel({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <h2 id={id} className={cn('eyebrow m-0 text-[11px]', className)}>
      {children}
    </h2>
  );
}

/** A section of a long form ("Payment details"): a line over it sets it apart from the fields above. */
export function FormSection({ children }: { children: ReactNode }) {
  return <h2 className="eyebrow mt-1.5 mb-0 border-t border-line pt-4 text-[11px]">{children}</h2>;
}

/** Eyebrow, the screen's title, the one line that says what matters, actions on the right. */
export function ScreenHeader({ eyebrow, title, line, actions }: { eyebrow: string; title: string; line: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div className="min-w-0 max-w-[68ch]">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-1.5 font-body text-[34px] leading-tight font-bold break-words hyphens-auto text-ink">{title}</h1>
        <p className="mt-1.5 text-sm text-ink-2" aria-live="polite">{line}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** A card: one tone up from the ground with a 1px line. No shadow. */
export function Panel({ children, className, as: As = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'form' } & Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'>) {
  return (
    <As className={cn('rounded-card border border-line bg-surface p-3.5 sm:p-[18px]', className)} {...rest}>
      {children}
    </As>
  );
}

/** The numbered square for keyboard shortcuts, filled gold when active, as in the attendance tracker. */
export function KeyBadge({ n, active = false }: { n: number | string; active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-[22px] shrink-0 place-items-center rounded-pill border font-display text-[11px] font-bold',
        active ? 'border-gold bg-gold text-gold-ink' : 'border-line bg-surface-2 text-ink-2',
      )}
    >
      {n}
    </span>
  );
}

const PILL: Record<Tone, string> = {
  good: 'text-good border-good/55',
  warn: 'text-warn border-warn/55',
  bad: 'text-bad border-bad/55',
  neutral: 'text-ink-2 border-line-bright',
};

/** Outlined status capsule in Orbitron capitals, as in the attendance tracker. */
export function StatusPill({ status, tone }: { status: string; tone: Tone }) {
  return (
    <span className={cn('inline-block rounded-full border px-2.5 py-0.5 font-display text-[11px] font-semibold tracking-[0.04em] whitespace-nowrap uppercase', PILL[tone])}>
      {status}
    </span>
  );
}

/** A module tag in the activity log ("CV"). */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block min-w-[38px] rounded-[3px] bg-gold-tint px-1.5 py-0.5 text-center font-display text-[11px] font-bold text-gold-bright">
      {children}
    </span>
  );
}

/** One sentence and the one action that fixes it. */
export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-2.5 py-5 text-[13px] text-ink-2">
      <p className="m-0">{text}</p>
      {action}
    </div>
  );
}

export interface Figure {
  label: string;
  value: string;
  caption: string;
}

/** The most figures a strip shows in one row; more than these go four to a row, so a peso amount always fits. */
const ONE_ROW = 5;

/**
 * One container split by 1px lines: label, figure, and what the figure counts. No icons. Up to five are in one row from
 * 1280px wide, more are four to a row from 1000px; narrower, they wrap onto as many rows as they need, two to a row on a phone with
 * the lead figure across both. A figure is never cut short: a long one is set smaller to fit its cell.
 */
export function FigureStrip({ figures, lead }: { figures: Figure[]; lead?: number }) {
  const oneRow = figures.length <= ONE_ROW;
  // Two to a row on a phone: with the lead across both, an odd one left over at the end is as wide as its row.
  const oddEnd = (figures.length - (lead === undefined ? 0 : 1)) % 2 === 1;

  return (
    // Each figure draws the line above and left of it; the grid is pulled 1px up and left under the clipped edge, so
    // only the lines between figures show, however they wrap.
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      {/* The lead figure is drawn larger, so its column is wider: a peso amount must never be cut off. */}
      <dl
        className={cn(
          'm-0 -mt-px -ml-px grid grid-flow-dense grid-cols-2 min-[700px]:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]',
          oneRow ? 'xl:[grid-template-columns:var(--figure-columns)]' : 'min-[1000px]:grid-cols-4',
        )}
        // SAFETY: a custom property is a valid inline style, which React passes on as it is; CSSProperties lists none.
        style={{ '--figure-columns': figures.map((_, i) => `minmax(0, ${i === lead ? 1.6 : 1}fr)`).join(' ') } as CSSProperties}
      >
        {figures.map((f, i) => (
          <div
            key={f.label}
            className={cn(
              '@container min-w-0 border-t border-l border-line px-3.5 py-3.5 min-[700px]:px-[18px] min-[700px]:py-4',
              (i === lead || (oddEnd && i === figures.length - 1)) && 'max-[699px]:col-span-2',
            )}
          >
            <dt className="text-[12.5px] font-medium text-ink-2">{f.label}</dt>
            <dd className={cn('m-0 mt-1 font-display whitespace-nowrap tabular-nums text-ink', i === lead ? 'text-[clamp(16px,11cqi,28px)]' : 'text-[clamp(16px,11cqi,24px)]')}>{f.value}</dd>
            <dd className="m-0 mt-0.5 text-xs text-ink-2">{f.caption}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
