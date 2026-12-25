import { Tooltip } from '@base-ui/react/tooltip';
import { createContext, useContext, useState, type ReactElement, type ReactNode } from 'react';
import { cn } from './primitives';

interface Said {
  text: string;
  keys?: string;
  side: 'top' | 'right';
  /** Its words start where those it is on do, past its own padding and border, so a name cut short reads on in place. */
  fromStart: boolean;
}

const TipsContext = createContext<Tooltip.Handle<Said> | null>(null);

/** Whether the words in an element are cut short with "…", by itself or by what holds it (a register's cell). */
export function cutShort(el: Element): boolean {
  for (let at: Element | null = el; at; at = at.parentElement) {
    if (getComputedStyle(at).textOverflow === 'ellipsis') return at.scrollWidth > at.clientWidth;
  }

  return false;
}

/**
 * Keystone's tooltip, in place of the browser's own (`title`): a few words on what the pointer rests on, or what the
 * keyboard is on. There is one on screen at a time, so moving along a row of controls shows each at once. Nothing opens
 * by touch, so what a person must know is never only here. `says` is what its words are:
 * - `more`: something the control does not say itself. It is read aloud as the control's description.
 * - `name`: the control's own name, where only its icon shows.
 * - `cut`: the words it is on, in full, shown only while they are cut short.
 */
export function Tip({ text, says = 'more', keys, side = 'top', children }: {
  text: string | undefined;
  says?: 'more' | 'name' | 'cut';
  /** The keys that do the same ("Ctrl+1"), set apart from the words. */
  keys?: string;
  side?: Said['side'];
  /** The one element it is on. */
  children: ReactElement;
}) {
  const tips = useContext(TipsContext);

  // Drawn on its own, outside Keystone (one part's test, a paper as text): the element as it is.
  if (!tips) return children;

  return (
    <Tooltip.Trigger
      handle={tips}
      payload={{ text: text ?? '', keys, side, fromStart: says === 'cut' }}
      disabled={!text}
      aria-description={says === 'more' ? text : keys}
      data-tip-cut={says === 'cut' ? '' : undefined}
      render={children}
    />
  );
}

/** Holds the one tooltip every `Tip` inside it opens. `FeedbackProvider` puts it round the whole app. */
export function TipProvider({ children }: { children: ReactNode }) {
  const [tips] = useState(() => Tooltip.createHandle<Said>());

  return (
    <Tooltip.Provider delay={450}>
      <TipsContext.Provider value={tips}>{children}</TipsContext.Provider>
      <Tooltip.Root
        handle={tips}
        disableHoverablePopup
        onOpenChange={(open, { trigger, cancel }) => {
          if (open && trigger?.hasAttribute('data-tip-cut') && !cutShort(trigger)) cancel();
        }}
      >
        {({ payload: said }) => said?.text && (
          <Tooltip.Portal>
            <Tooltip.Positioner side={said.side} align={said.fromStart ? 'start' : 'center'} alignOffset={said.fromStart ? -11 : 0} sideOffset={7} collisionPadding={8} className="pointer-events-none z-70">
              <Tooltip.Popup
                data-ui="tip"
                className={cn(
                  'ui-scaled flex max-w-[min(340px,calc(var(--window-w)-16px))] items-center gap-2.5 rounded-control border border-line-bright/70 bg-surface-3 px-2.5 py-1.5 text-[12.5px] leading-[1.45] font-medium text-ink',
                  'shadow-[inset_0_1px_0_var(--lit),0_10px_28px_-8px_rgb(0_0_0/0.6)] transition-opacity duration-100 ease-out data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:opacity-0', // taste-skill-ignore: a tooltip floats
                )}
              >
                <span className="min-w-0 text-pretty break-words whitespace-pre-line">{said.text}</span>
                {said.keys && <kbd className="shrink-0 rounded-[4px] bg-ink/10 px-1.5 font-body text-[11px] leading-[18px] font-semibold text-ink-2">{said.keys}</kbd>}
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        )}
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
