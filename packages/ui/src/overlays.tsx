import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog } from '@base-ui/react/dialog';
import { Toast } from '@base-ui/react/toast';
import { Check, Search, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Checkbox } from './fields';
import { readLook, type Look } from './look';
import { Button, cn } from './primitives';
import { TipProvider } from './tip';

// Dialogs and toasts are real overlays, so they may float.
const POPUP = cn(
  'ui-scaled fixed top-1/2 left-1/2 z-60 max-h-[calc(var(--window-h)-32px)] w-[min(460px,calc(var(--window-w)-32px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card border border-surface-3 bg-surface p-card',
  'shadow-[0_16px_48px_rgb(0_0_0/0.55)] outline-none transition-[opacity,transform] duration-150 ease-out', // taste-skill-ignore: a dialog floats
  'data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0',
);

const BACKDROP = 'fixed inset-0 z-40 bg-black/60 transition-opacity duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0';

// ---------- confirmation for destructive or irreversible actions ----------

interface ConfirmRequest {
  title: string;
  body: string;
  confirm: string;
  /** Destructive or irreversible: the button is red, and stays off until "I understand…" is ticked. */
  danger?: boolean;
  /** It can be put back by hand (a holiday, a bank account typed again), so nothing has to be ticked first. */
  undoable?: boolean;
  onConfirm: () => void;
}

/** What a destructive confirmation asks to be ticked before its button works. */
export const UNDERSTOOD = 'I understand this can’t be undone';

const ConfirmContext = createContext<(r: ConfirmRequest) => void>(() => {});

/** Ask before anything that cannot be undone: `confirm({ title, body, confirm, onConfirm })`. */
export const useConfirm = () => useContext(ConfirmContext);

function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [open, setOpen] = useState(false);
  // Ticked afresh for every request: one confirmation never carries over to the next.
  const [understood, setUnderstood] = useState(false);
  const ask = useCallback((r: ConfirmRequest) => { setRequest(r); setUnderstood(false); setOpen(true); }, []);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <AlertDialog.Root open={open} onOpenChange={setOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className={BACKDROP} />
          <AlertDialog.Popup className={POPUP}>
            <AlertDialog.Title className="m-0 text-base font-semibold text-ink">{request?.title}</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 mb-0 text-[13px] text-ink-2">{request?.body}</AlertDialog.Description>
            {request?.danger && !request.undoable && (
              <div className="mt-4 rounded-control bg-ink/6 px-3 py-2.5">
                <Checkbox checked={understood} onChange={setUnderstood}>{UNDERSTOOD}</Checkbox>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <AlertDialog.Close render={<Button />}>Cancel</AlertDialog.Close>
              <Button
                kind={request?.danger ? 'danger' : 'primary'}
                disabled={request?.danger && !request.undoable && !understood}
                onClick={() => { setOpen(false); request?.onConfirm(); }}
              >
                {request?.confirm}
              </Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ConfirmContext.Provider>
  );
}

/**
 * A dialog that needs an answer, opened and closed by its owner: clicking past it or pressing Escape does not close it.
 * `children` are its buttons; `initialFocus` is the one focused when it opens (the safe answer), else the first.
 */
export function AlertSheet({ open, title, description, initialFocus, children }: {
  open: boolean;
  title: string;
  description: string;
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  return (
    <AlertDialog.Root open={open}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={BACKDROP} />
        <AlertDialog.Popup className={POPUP} initialFocus={initialFocus}>
          <AlertDialog.Title className="m-0 text-base font-semibold text-ink">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 mb-0 text-[13px] text-ink-2">{description}</AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">{children}</div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/**
 * The buttons at the foot of a form in a `Sheet`. They stay at the foot of the dialog while a long form scrolls, so
 * Save is never out of sight.
 */
export function SheetActions({ children }: { children: ReactNode }) {
  return <div className="sticky -bottom-card z-10 -mx-card mt-1 -mb-card flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-card py-3">{children}</div>;
}

/** A plain dialog for forms and pickers. */
export function Sheet({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={BACKDROP} />
        <Dialog.Popup className={cn(POPUP, 'w-[min(560px,calc(var(--window-w)-32px))]')}>
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="m-0 text-base font-semibold text-ink">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="grid size-8 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink">
              <X size={16} aria-hidden="true" />
            </Dialog.Close>
          </div>
          {description && <Dialog.Description className="mt-1.5 mb-0 text-[13px] text-ink-2">{description}</Dialog.Description>}
          <div className="mt-5">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * A panel the height of the window, from its left edge: a phone's menu. `title` names it for screen readers; `header`
 * sits across its top, beside the button that closes it.
 */
export function Drawer({ open, onOpenChange, title, header, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; header?: ReactNode; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={BACKDROP} />
        <Dialog.Popup
          className={cn(
            'ui-scaled fixed inset-y-0 left-0 z-60 flex w-[min(320px,calc(var(--window-w)-48px))] flex-col bg-rail outline-none',
            'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]',
            'shadow-[16px_0_48px_rgb(0_0_0/0.55)] transition-transform duration-200 ease-out motion-reduce:transition-none', // taste-skill-ignore: a drawer floats
            'data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full',
          )}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <div className="flex shrink-0 items-center justify-between gap-3 py-2.5 pr-2 pl-4">
            {header}
            <Dialog.Close aria-label="Close" className="grid size-10 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink">
              <X size={18} aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** One choice in a `Palette`: its words, a short hint after them (a key), and what is drawn before them. */
export interface PaletteItem {
  id: string;
  label: string;
  /** What else it is found by: its section, a longer name. */
  also?: string;
  hint?: string;
  icon?: ReactNode;
}

/** The choices whose words hold every word typed, in the order given. */
export function paletteMatches<T extends PaletteItem>(items: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  return items.filter((item) => {
    const text = `${item.label} ${item.also ?? ''}`.toLowerCase();

    return words.every((w) => text.includes(w));
  });
}

/**
 * Pick one of a list by typing part of its name: the list narrows as you type, the arrow keys move through it, Enter
 * picks, Escape closes. `empty` is said when nothing matches.
 */
export function Palette({ open, onOpenChange, title, placeholder, items, onPick, empty, focusAfter }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  placeholder: string;
  items: readonly PaletteItem[];
  onPick: (id: string) => void;
  empty: string;
  /** What takes the focus once something is picked (the screen it opened). Closed without a pick, it goes back where it was. */
  focusAfter?: () => HTMLElement | null;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useId();
  const picked = useRef(false);
  const shown = useMemo(() => paletteMatches(items, query), [items, query]);
  const current = shown[Math.min(active, shown.length - 1)];
  const optionId = (item: PaletteItem) => `${list}-${item.id}`;

  // Opened afresh every time, with the whole list.
  useEffect(() => {
    if (open) {
      picked.current = false;
      setQuery('');
      setActive(0);
    }
  }, [open]);

  useEffect(() => {
    if (current) document.getElementById(optionId(current))?.scrollIntoView({ block: 'nearest' });
  });

  const pick = (item: PaletteItem | undefined) => {
    if (!item) return;
    picked.current = true;
    onOpenChange(false);
    onPick(item.id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const last = shown.length - 1;
    const next = new Map([['ArrowDown', Math.min(active + 1, last)], ['ArrowUp', Math.max(active - 1, 0)], ['Home', 0], ['End', last]]).get(e.key);

    if (next !== undefined && shown.length) {
      e.preventDefault();
      setActive(next);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(current);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={BACKDROP} />
        <Dialog.Popup
          finalFocus={() => (picked.current && focusAfter ? focusAfter() : true)}
          className={cn(
            'ui-scaled fixed top-[max(16px,calc(var(--window-h)*0.12))] left-1/2 z-60 flex max-h-[min(520px,calc(var(--window-h)-32px))] w-[min(520px,calc(var(--window-w)-32px))] -translate-x-1/2 flex-col overflow-hidden rounded-card border border-surface-3 bg-surface outline-none',
            'shadow-[0_16px_48px_rgb(0_0_0/0.55)] transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none', // taste-skill-ignore: a dialog floats
            'data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0',
          )}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <div className="flex shrink-0 items-center gap-2.5 border-b border-line px-4">
            <Search size={16} aria-hidden="true" className="shrink-0 text-ink-3" />
            <input
              role="combobox"
              aria-label={title}
              aria-expanded="true"
              aria-controls={shown.length ? list : undefined}
              aria-autocomplete="list"
              aria-activedescendant={current ? optionId(current) : undefined}
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }}
              onKeyDown={onKeyDown}
              className="h-12 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-3"
            />
          </div>
          {shown.length ? (
            <ul id={list} role="listbox" aria-label={title} className="m-0 min-h-0 flex-1 list-none overflow-y-auto p-1.5">
              {shown.map((item) => (
                // The input keeps the focus and moves through the list (aria-activedescendant); a click picks too.
                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events
                <li
                  key={item.id}
                  id={optionId(item)}
                  role="option"
                  aria-selected={item === current}
                  onPointerMove={() => setActive(shown.indexOf(item))}
                  onClick={() => pick(item)}
                  className={cn(
                    'flex h-10 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-[13px] font-semibold',
                    item === current ? 'bg-surface-2 text-ink' : 'text-ink-2',
                  )}
                >
                  {item.icon && <span aria-hidden="true" className="grid size-[22px] shrink-0 place-items-center">{item.icon}</span>}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && <span className="shrink-0 text-[12px] font-normal text-ink-3">{item.hint}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="m-0 px-4 py-6 text-center text-[13px] text-ink-2">{empty}</p>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ---------- toasts ----------

/** How long a message stays up, in milliseconds, as chosen on this device; 0 until it is closed. */
export function messageTime(type: 'success' | 'error' | 'info', chosen: Look['messages']): number {
  if (chosen === 'stay') return 0;

  if (chosen === 'long') return 10_000;

  return type === 'success' ? 3200 : 6000;
}

/**
 * `notify("CV-2026-0142 saved.")`, `notify(text, "error")` for a refusal, or `notify(text, "info")` for a quiet word of
 * something that happened elsewhere, which stays up a little longer, to be read.
 */
export function useNotify() {
  const manager = Toast.useToastManager();

  return useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'success') => manager.add({ title: text, type, timeout: messageTime(type, readLook().messages) }),
    [manager],
  );
}

/** The edge of the window the toasts show at. */
export type ToastEdge = 'top' | 'bottom';

/** Where the toasts are drawn: at an edge of the window, and how far up from its foot to clear what is pinned there. */
interface ToastPlace { edge: ToastEdge; lift: number }

/** A box on the screen, as `getBoundingClientRect` measures one. */
export interface ScreenBox { top: number; right: number; bottom: number; left: number }

/** Where an element is, as a plain box: a DOMRect's sides are getters, which spreading it (`{ ...rect }`) leaves out. */
export function boxOf(el: Element): ScreenBox {
  const { top, right, bottom, left } = el.getBoundingClientRect();

  return { top, right, bottom, left };
}

/** Whether two boxes on the screen overlap. */
const overlap = (a: ScreenBox, b: ScreenBox | null) => !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Where the toasts go. They stay at their edge of the window (`edge`, where they take up `stack`) unless they would
 * cover less of what a person is working on at the other edge, as far from it: the control in use (`control`) counts
 * most, then the rest of what it is part of (`area`, its form or panel). A tie stays put. `height` is the window's.
 */
export function toastEdge(edge: ToastEdge, stack: ScreenBox, height: number, control: ScreenBox | null, area: ScreenBox | null): ToastEdge {
  const gap = edge === 'bottom' ? height - stack.bottom : stack.top;
  const size = stack.bottom - stack.top;
  const other = edge === 'bottom' ? { ...stack, top: gap, bottom: gap + size } : { ...stack, top: height - gap - size, bottom: height - gap };
  const covered = (at: ScreenBox) => (overlap(at, control) ? 2 : 0) + (overlap(at, area) ? 1 : 0);

  return covered(other) < covered(stack) ? (edge === 'bottom' ? 'top' : 'bottom') : edge;
}

/** The control a press lands on. A press beside every control counts as being on what it landed on. */
const CONTROL = 'a[href], button, input, select, textarea, summary, label, [contenteditable="true"], [tabindex], [role="button"], [role="checkbox"], [role="combobox"], [role="option"], [role="row"], [role="switch"], [role="tab"]';

/** What a control is part of, whose other controls a person uses next: its form or its tabs, or else the panel it is in. */
const AREA = '[role="tablist"], form, fieldset, section, [role="form"], [role="group"], [role="region"]';

/** A bar pinned to the foot of the window (a form's save row, what can be done to the rows ticked): the toasts sit above it. */
const PINNED = '[data-pinned-bar]';

/** How far the toasts keep from the edge of the window they show at. */
const TOAST_GAP = 20;

/**
 * How far up the toasts move at the bottom of the window to clear the pinned bars they would cover there, wherever they
 * are drawn now: a bar at the foot, and one a little above it, where its form ends.
 */
export function toastLift(stack: ScreenBox, height: number, bars: ScreenBox[]): number {
  const rest = { ...stack, top: height - TOAST_GAP - (stack.bottom - stack.top), bottom: height };

  return Math.max(0, ...bars.map((bar) => (bar.bottom > bar.top && overlap(bar, rest) ? height - bar.top : 0)));
}

/** Dialogs, menus and lists open in front of the toasts (the z-index scale in styles.css): the toasts never cover them. */
const IN_FRONT = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

/** How a person moves to a control: a press (seen again as a click, once what it did is drawn), or the keyboard. */
const MOVES = ['pointerdown', 'click', 'focusin'] as const;

/**
 * The edge the toasts show at (`toastEdge`), kept off what a person is working on: the control they last pressed or
 * moved to, with its form or panel. Weighed again before a new toast is drawn, once what a press or a move to another
 * control did is drawn, and as the page scrolls or the window changes size; back at the bottom once the toasts are gone.
 */
function useToastEdge(viewport: RefObject<HTMLDivElement | null>, count: number): ToastPlace {
  const [edge, setEdge] = useState<ToastEdge>('bottom');
  const [lift, setLift] = useState(0);
  const using = useRef<Element | null>(null);

  const place = useCallback(() => {
    const stack = viewport.current;
    const control = using.current;

    if (!stack?.childElementCount) return;
    const at = boxOf(stack);

    setLift(toastLift(at, window.innerHeight, [...document.querySelectorAll(PINNED)].map(boxOf)));

    if (!control?.isConnected || control.closest(IN_FRONT)) return;
    const area = control.closest(AREA);
    // The edge the toasts are drawn at: a move not drawn yet has not changed what they cover.
    const now = stack.dataset.edge === 'top' ? 'top' : 'bottom';
    const next = toastEdge(now, at, window.innerHeight, boxOf(control), area ? boxOf(area) : null);

    if (next !== now) setEdge(next);
  }, [viewport]);

  useLayoutEffect(place, [count, place]);

  useEffect(() => {
    let frame = 0;

    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };

    const use = (e: Event) => {
      if (!(e.target instanceof Element) || viewport.current?.contains(e.target)) return;
      using.current = e.target.closest(CONTROL) ?? e.target;
      soon();
    };

    const scroll = { capture: true, passive: true };

    for (const type of MOVES) document.addEventListener(type, use, true);
    document.addEventListener('scroll', soon, scroll);
    window.addEventListener('resize', soon);

    return () => {
      cancelAnimationFrame(frame);

      for (const type of MOVES) document.removeEventListener(type, use, true);
      document.removeEventListener('scroll', soon, scroll);
      window.removeEventListener('resize', soon);
    };
  }, [place, viewport]);

  useEffect(() => {
    if (!count) setEdge('bottom');
  }, [count]);

  return { edge, lift };
}

function Toasts() {
  const { toasts } = Toast.useToastManager();
  const viewport = useRef<HTMLDivElement>(null);
  const { edge, lift } = useToastEdge(viewport, toasts.length);
  const top = edge === 'top';

  return (
    <Toast.Portal>
      {/*
        Centred beside the rail from 768px, and across the whole width on a phone, where the rail is a menu. At the bottom
        of the window, or at the top while the bottom would cover what a person is working on (useToastEdge). The newest
        is the furthest from the edge, so the others stay where they are; one past the limit waits out of sight.
      */}
      <Toast.Viewport
        ref={viewport}
        data-edge={edge}
        style={top || !lift ? undefined : { bottom: `calc(${lift + 8}px / var(--ui-scale))` }}
        className={cn(
          // Only the toasts themselves take a press, not the gaps between them.
          'ui-scaled pointer-events-none fixed right-0 left-0 z-50 mx-auto flex w-[min(520px,calc(var(--window-w)-32px))] flex-col items-center gap-2 outline-none md:left-[var(--size-rail)] md:w-[min(520px,calc(var(--window-w)-var(--size-rail)-32px))]',
          top ? 'top-[max(20px,env(safe-area-inset-top))]' : 'bottom-[max(20px,env(safe-area-inset-bottom))]',
        )}
      >
        {(top ? [...toasts].reverse() : toasts).map((t) => (
          <Toast.Root
            key={t.id}
            toast={t}
            swipeDirection={[top ? 'up' : 'down', 'right']}
            className={cn(
              'pointer-events-auto flex w-full items-start gap-3 rounded-control px-4 py-2.5 text-[13px] font-semibold data-[limited]:hidden',
              'shadow-[0_10px_30px_rgb(0_0_0/0.45)] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none', // taste-skill-ignore: toasts float
              'data-[ending-style]:opacity-0 data-[starting-style]:opacity-0',
              top ? 'data-[ending-style]:-translate-y-2 data-[starting-style]:-translate-y-2' : 'data-[ending-style]:translate-y-2 data-[starting-style]:translate-y-2',
              t.type === 'error' ? 'bg-surface-3 text-bad' : 'bg-surface-3 text-ink',
            )}
          >
            {t.type === 'success' && <Check size={16} strokeWidth={2.25} aria-hidden="true" className="mt-0.5 shrink-0 text-good" />}
            <Toast.Content className="min-w-0 flex-1">
              <Toast.Title className="m-0 text-pretty" />
            </Toast.Content>
            <Toast.Close aria-label="Dismiss" className="-mr-1 grid size-6 shrink-0 place-items-center rounded-inner opacity-70 hover:opacity-100">
              <X size={14} aria-hidden="true" />
            </Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider limit={3}>
      <TipProvider>
        <ConfirmProvider>
          {children}
          <Toasts />
        </ConfirmProvider>
      </TipProvider>
    </Toast.Provider>
  );
}
