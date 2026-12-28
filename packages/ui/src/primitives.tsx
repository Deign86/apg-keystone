import { clsx, type ClassValue } from 'clsx';
import { TriangleAlert } from 'lucide-react';
import { extendTailwindMerge } from 'tailwind-merge';
import { forwardRef, useId, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';

// The names tokens.json gives a corner and a card's inset, so a class passed in replaces the component's own.
const twMerge = extendTailwindMerge({ extend: { theme: { radius: ['card', 'control', 'inner'], spacing: ['card'] } } });

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** The first letters of a person's first two names, for the disc that stands for them: "AC". */
export const initialsOf = (name: string): string => name.split(/\s+/).map((w) => w[0] ?? '').filter((c) => /\p{L}/u.test(c)).slice(0, 2).join('').toUpperCase();

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

// ---------- buttons ----------

const BUTTON = {
  primary: 'bg-gold text-gold-ink hover:bg-gold-hover',
  secondary: 'bg-ink/8 text-ink hover:bg-ink/14',
  quiet: 'bg-transparent text-ink-2 hover:bg-ink/8 hover:text-ink',
  danger: 'bg-bad-soft text-bad hover:bg-bad-mark/28',
} as const;

/** No `title`: words on hover are a `Tip`'s, never the browser's own. */
export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> {
  kind?: keyof typeof BUTTON;
  size?: 'md' | 'sm';
}

/** One gold primary per screen; the rest are soft fills over whatever they lie on: secondary, quiet and danger. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { kind = 'secondary', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap select-none',
        'transition-[background-color,transform] duration-150 ease-out active:scale-[0.97]',
        'disabled:pointer-events-none disabled:opacity-40',
        size === 'md' ? 'h-9 px-4 text-[13px]' : 'h-7 px-2.5 text-[13px]',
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

/** The heading inside a card ("Waiting on you"). */
export function SectionLabel({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <h2 id={id} className={cn('m-0 text-[15px] leading-6 font-semibold text-ink', className)}>
      {children}
    </h2>
  );
}

/** A section of a long form ("Payment details"): a line over it sets it apart from the fields above. */
export function FormSection({ children }: { children: ReactNode }) {
  return <h2 className="mt-1 mb-0 border-t border-line pt-5 text-sm font-semibold text-ink">{children}</h2>;
}

/** The screen's title with what it belongs to beside it, the one line that says what matters, actions on the right. */
export function ScreenHeader({ eyebrow, title, line, actions }: { eyebrow?: string; title: string; line: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-[110ch]">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="m-0 font-body text-[26px] leading-[1.25] font-semibold break-words hyphens-auto text-ink">{title}</h1>
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        </div>
        <p className="mt-0.5 mb-0 text-sm text-ink-2" aria-live="polite">{line}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** A card: a surface one tone up from the ground, lit along its top edge. */
export function Panel({ children, className, as: As = 'section', ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'form' } & Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'>) {
  return (
    <As className={cn('plane rounded-card p-card', className)} {...rest}>
      {children}
    </As>
  );
}

/**
 * One thing on a page of settings: what it is and one sentence on it, and at the right its button or its fields (under
 * them on a narrow page). Rows share a card, a thin line between them. `grave` is one that cannot be taken back: marked before it is read.
 */
export function SettingRow({ title, line, grave, ...more }: { title: string; line?: ReactNode; grave?: boolean } & ({ action?: ReactNode; children?: undefined } | { action?: undefined; children: ReactNode })) {
  const { action, children } = more;
  const id = useId();

  return (
    <section aria-labelledby={id} className="@container border-t border-line py-5 first:border-t-0 first:pt-0 last:pb-0">
      <div className={cn('gap-x-8 gap-y-3', children ? 'grid @min-[680px]:grid-cols-[260px_minmax(0,1fr)]' : 'flex flex-wrap items-center justify-between')}>
        <div className={cn('flex min-w-0 items-start gap-3', !children && 'flex-1 basis-64')}>
          {grave && <span aria-hidden="true" className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-control bg-bad-soft text-bad"><TriangleAlert size={18} strokeWidth={1.75} /></span>}
          <div className="min-w-0">
            <SectionLabel id={id} className={cn(grave && 'text-bad')}>{title}</SectionLabel>
            {line && <p className="m-0 mt-0.5 max-w-[64ch] text-[13px] text-pretty text-ink-2">{line}</p>}
          </div>
        </div>
        {children ? <div className="min-w-0">{children}</div> : action}
      </div>
    </section>
  );
}

/** The numbered square for keyboard shortcuts, filled gold when active, as in the attendance tracker. */
export function KeyBadge({ n, active = false }: { n: number | string; active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-[22px] shrink-0 place-items-center rounded-inner text-[11px] font-bold tabular-nums',
        active ? 'bg-gold text-gold-ink' : 'bg-surface-3 text-ink-2',
      )}
    >
      {n}
    </span>
  );
}

const DOT: Record<Tone, string> = { good: 'bg-good-mark', warn: 'bg-warn-mark', bad: 'bg-bad-mark', neutral: 'bg-ink-3' };

/** A status: a coloured dot and its word, so it never rests on colour alone. */
export function StatusPill({ status, tone }: { status: string; tone: Tone }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap', tone === 'neutral' ? 'text-ink-2' : 'text-ink')}>
      <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', DOT[tone])} />
      {status}
    </span>
  );
}

/** A module tag in the activity log ("CV"). */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block min-w-[38px] rounded-inner bg-ink/8 px-1.5 py-0.5 text-center text-[11px] font-semibold text-ink-2">
      {children}
    </span>
  );
}

/**
 * The keystone from Keystone's logo, its outline alone, in the colour of the text around it. It is Keystone's
 * signature, so it stays in two places: the selected screen in the rail and empty screens.
 */
export function KeystoneMark({ className }: { className?: string }) {
  return <svg viewBox="0 0 125 160" aria-hidden="true" className={cn('shrink-0 fill-current', className)}><path d="M24 0h77l-5 24h29L89 160H36L0 24h29z" /></svg>;
}

/** An empty screen: one sentence and the one action that fixes it. */
export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-5 text-[13px] text-ink-2">
      <KeystoneMark className="h-8 w-[25px] text-surface-3" />
      <p className="m-0 max-w-[68ch] text-pretty">{text}</p>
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
 * Figures side by side, each on its own surface: label, figure, and what the figure counts. Up to five are in one row from
 * 1280px wide, more are four to a row from 1000px; narrower, they wrap onto as many rows as they need, two to a row on a phone with
 * the lead figure across both. A figure is never cut short: a long one is set smaller to fit its cell.
 */
export function FigureStrip({ figures, lead }: { figures: Figure[]; lead?: number }) {
  const oneRow = figures.length <= ONE_ROW;
  // Two to a row on a phone: with the lead across both, an odd one left over at the end is as wide as its row.
  const oddEnd = (figures.length - (lead === undefined ? 0 : 1)) % 2 === 1;

  return (
    <div>
      {/* The lead figure is drawn larger, so its column is wider: a peso amount must never be cut off. */}
      <dl
        className={cn(
          'm-0 grid grid-flow-dense grid-cols-2 gap-3 min-[700px]:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]',
          oneRow ? 'xl:[grid-template-columns:var(--figure-columns)]' : 'min-[1000px]:grid-cols-4',
        )}
        // SAFETY: a custom property is a valid inline style, which React passes on as it is; CSSProperties lists none.
        style={{ '--figure-columns': figures.map((_, i) => `minmax(0, ${i === lead ? 1.6 : 1}fr)`).join(' ') } as CSSProperties}
      >
        {figures.map((f, i) => (
          <div
            key={f.label}
            className={cn(
              'plane @container min-w-0 rounded-card px-card py-4',
              (i === lead || (oddEnd && i === figures.length - 1)) && 'max-[699px]:col-span-2',
            )}
          >
            <dt className="text-[12.5px] font-medium text-ink-2">{f.label}</dt>
            <dd className={cn('m-0 mt-0.5 font-semibold whitespace-nowrap tabular-nums text-ink', i === lead ? 'text-[clamp(16px,11cqi,28px)]' : 'text-[clamp(16px,11cqi,22px)]',
              // An odd one across both columns is set no larger than the others.
              i !== lead && oddEnd && i === figures.length - 1 && 'max-[699px]:text-[clamp(16px,4.85cqi,22px)]')}>{f.value}</dd>
            <dd className="m-0 mt-0.5 text-xs text-ink-2">{f.caption}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
