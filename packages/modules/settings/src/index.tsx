import { cn, EmptyState, Panel, ScreenHeader } from '@keystone/ui';
import { ModuleScreen, settingsOf, useChangedScreens, useKeystone, type ModuleDef, type SettingsGroup } from '@keystone/kit';
import { ChevronLeft, ChevronRight, Settings as SettingsIcon, Square } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const ID = 'settings';

/** The room the list and a page need side by side; with less (a phone, an upright tablet), one shows at a time. */
const BESIDE = 700;

/** How much less keeps them side by side: more than a scroll bar takes, or one coming and going would flip them. */
const GIVE = 20;

/** Whether the list fits beside the page here, or null until it is measured. Where it cannot be, it does. */
function useBeside(root: RefObject<HTMLElement>): boolean | null {
  const [beside, setBeside] = useState<boolean | null>(null);

  useLayoutEffect(() => {
    const el = root.current;

    if (!el) return;
    const measure = () => setBeside((was) => !el.clientWidth || el.clientWidth >= (was ? BESIDE - GIVE : BESIDE));

    measure();
    const watch = new ResizeObserver(measure);

    watch.observe(el);

    return () => watch.disconnect();
  }, [root]);

  return beside;
}

/** The pages in their groups. Beside a page it is a quiet column, in view while the page scrolls where it fits; alone, each page is a row that says what it holds. */
function List({ groups, open, beside }: { groups: SettingsGroup[]; open?: string; beside: boolean }) {
  const { go } = useKeystone();
  const changed = useChangedScreens();

  return (
    <nav aria-label="Settings" className={cn('flex flex-col', beside ? '[@media(min-height:600px)]:sticky [@media(min-height:600px)]:top-0 w-[208px] shrink-0 gap-4 self-start pr-6' : 'gap-5')}>
      {/* The page beside it has the screen's heading; alone, the list is under its own. */}
      {beside && <p className="m-0 px-2.5 text-lg leading-8 font-semibold text-ink">Settings</p>}
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`settings-${g.id}`}>
          <h2 id={`settings-${g.id}`} className={cn('m-0 font-medium text-ink-3', beside ? 'mb-1 px-2.5 text-xs' : 'mb-2 text-[13px]')}>{g.title}</h2>
          <ul className={cn('m-0 flex list-none flex-col p-0', beside ? 'gap-px' : 'plane rounded-card p-1.5')}>
            {g.pages.map((m) => {
              const Icon = m.icon ?? Square;
              const active = m.id === open;

              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => go(m.id)}
                    data-page={m.id}
                    aria-current={active ? 'page' : undefined}
                    aria-label={m.soon ? `${m.title}, coming soon` : changed.has(m.id) ? `${m.title}, changed by someone else` : m.title}
                    aria-describedby={beside ? undefined : `settings-${m.id}-about`}
                    className={cn(
                      'flex w-full items-center text-left',
                      beside ? 'min-h-9 gap-2.5 rounded-control px-2.5 text-[13px]' : 'gap-3 rounded-control px-2.5 py-2.5 text-sm',
                      active ? 'bg-surface-3 font-semibold text-gold-bright' : cn('hover:bg-ink/6', beside ? 'font-medium text-ink-2 hover:text-ink' : 'font-semibold text-ink'),
                    )}
                  >
                    <span aria-hidden="true" className="relative shrink-0">
                      <Icon size={beside ? 16 : 18} strokeWidth={1.75} className={cn(!active && 'text-ink-2')} />
                      {changed.has(m.id) && <span className="absolute -top-1 -right-1 size-[7px] rounded-full bg-gold-bright" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      {m.title}
                      {!beside && <span id={`settings-${m.id}-about`} className="mt-0.5 block text-[13px] font-normal text-pretty text-ink-2">{m.blurb}</span>}
                    </span>
                    {m.soon && <span aria-hidden="true" className="shrink-0 rounded-pill border border-line px-1.5 text-[11px] leading-4 font-semibold text-ink-3">Soon</span>}
                    {!beside && <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ink-3" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

/**
 * The pages other parts declare for Settings (`ModuleDef.settings`, docs/adr/0081), read from the registry: the list on
 * the left, the page on the right. With no room for both, its own address is the list, and a page has a way back to it.
 * It knows no page by name, so taking a module out takes its page out.
 */
function Settings() {
  const { registry, route, go } = useKeystone();
  const root = useRef<HTMLDivElement>(null);
  const measured = useBeside(root);
  const beside = measured !== false;
  const groups = settingsOf(registry.modules);
  const pages = groups.flatMap((g) => g.pages);
  const asked = pages.find((m) => m.id === route);
  // With the list beside it there is always a page: the first, until one is picked. Never before it is known to fit,
  // or a phone would open on that page and not on the list.
  const first = measured ? pages[0]?.id : undefined;
  const page = asked ?? pages.find((m) => m.id === first);
  const last = useRef(asked?.id);

  // At the page's own address, so making the window narrow keeps the page, and what is typed on it.
  useEffect(() => { if (!asked && first) go(first); }, [asked, first, go]);

  // One at a time, what was pressed is gone with the list or the page it was on: the focus goes to what took its place.
  useEffect(() => {
    const was = last.current;

    last.current = asked?.id;

    if (beside || was === asked?.id) return;
    const next = asked ? root.current : root.current?.querySelector<HTMLElement>(`[data-page="${was}"]`);

    next?.focus({ preventScroll: true });
  }, [asked, beside]);

  return (
    <div ref={root} tabIndex={-1} className="outline-none">
      {!page && <ScreenHeader title="Settings" line="Your own, the company's, and who may use Keystone." />}
      {pages.length === 0 && <Panel><EmptyState text="No part installed here has settings." /></Panel>}
      <div className={cn(beside && 'flex min-h-[calc(var(--window-h)-6rem)]')}>
        {pages.length > 0 && (beside || !page) && <List groups={groups} open={page?.id} beside={beside} />}
        {page && (
          <div key={page.id} className={cn('min-w-0 flex-1 motion-safe:animate-[fade-in_180ms_ease-out]', beside && 'border-l border-line pl-8')}>
            {!beside && (
              <button type="button" onClick={() => go(ID)} className="mb-2 -ml-1.5 flex min-h-9 items-center gap-1 rounded-control pr-2.5 pl-1 text-[13px] font-medium text-ink-2 hover:text-ink">
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                Settings
              </button>
            )}
            <ModuleScreen module={page} />
          </div>
        )}
      </div>
    </div>
  );
}

export const settingsModule: ModuleDef = {
  id: ID,
  title: 'Settings',
  blurb: 'Your profile and this device, the company’s details, and who may use Keystone.',
  order: 88,
  // One entry, always in view under the rail's list.
  section: 'foot',
  icon: SettingsIcon,
  collectsSettings: true,
  Screen: Settings,
};
