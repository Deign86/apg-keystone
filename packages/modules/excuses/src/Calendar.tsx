import { Button, cn, Panel, SectionLabel, StatusPill } from '@keystone/ui';
import { longDate, today, weekdayOf } from '@keystone/core';
import { useKeystone } from '@keystone/kit';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { absencesIn, absencesLine, monthAfter, monthBefore, monthName, monthOf, names, statusTone, type Letter } from './rules';

// Monday first, as Keystone's weeks run. Few are absent on a weekend, so its days are narrower.
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLUMNS = '@min-[720px]:grid @min-[720px]:grid-cols-[repeat(5,minmax(0,1fr))_repeat(2,minmax(0,0.7fr))]';

/** Who is absent on each day of a month, by the letters waiting or approved. Each opens its letter. Where there is no room for a month's grid, it lists the days someone is absent. */
export function Calendar({ month, onMonth, onOpen }: { month: string; onMonth: (month: string) => void; onOpen: (l: Letter) => void }) {
  const { state, ctx } = useKeystone();
  const days = absencesIn(state, month);
  const now = today(ctx);

  return (
    <Panel aria-label="Absence calendar" className="@container flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0" aria-live="polite">
          <SectionLabel>{monthName(month)}</SectionLabel>
          <p className="m-0 text-[13px] text-pretty text-ink-2">{absencesLine(state, month, ctx)}</p>
        </div>
        <div className="flex gap-2">
          <Button aria-label="The month before" className="w-9 px-0" onClick={() => onMonth(monthBefore(month))}><ChevronLeft size={16} aria-hidden="true" /></Button>
          <Button disabled={month === monthOf(now)} onClick={() => onMonth(monthOf(now))}>This month</Button>
          <Button aria-label="The month after" className="w-9 px-0" onClick={() => onMonth(monthAfter(month))}><ChevronRight size={16} aria-hidden="true" /></Button>
        </div>
      </div>
      <div>
        <div aria-hidden="true" className={cn('hidden pb-2 text-xs text-ink-2', COLUMNS)}>{WEEK.map((d) => <span key={d} className="px-1.5">{d}</span>)}</div>
        <ol aria-label={`Absences in ${monthName(month)}`} className={cn('m-0 list-none p-0', COLUMNS)}>
          {days.map(({ date, letters }, i) => (
            <li
              key={date}
              aria-label={longDate(date)}
              aria-current={date === now ? 'date' : undefined}
              style={i ? undefined : { gridColumnStart: ((weekdayOf(date) + 6) % 7) + 1 }}
              className={cn('min-w-0 border-t border-line py-3 @min-[720px]:min-h-24 @min-[720px]:px-1 @min-[720px]:py-1.5', !letters.length && 'hidden @min-[720px]:block')}
            >
              <span className={cn('inline-block rounded-inner px-1.5 text-[13px] text-ink-2 tabular-nums', date === now && 'bg-ink/14 font-semibold text-ink')}>
                <span className="@min-[720px]:hidden">{WEEK[(weekdayOf(date) + 6) % 7]} </span>{Number(date.slice(8))}
              </span>
              {letters.length > 0 && (
                <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                  {letters.map((l) => (
                    <li key={l.no}>
                      <button type="button" onClick={() => onOpen(l)} className="block w-full rounded-control bg-ink/6 px-2 py-1.5 text-left text-[13px] transition-colors duration-150 ease-out hover:bg-ink/12">
                        <span className="block font-semibold [overflow-wrap:anywhere] text-ink">{names(l).join(', ')}</span>{' '}
                        <StatusPill status={l.status} tone={statusTone(l.status)} />
                        {l.half && <span className="block text-xs text-ink-2">{l.half === 'morning' ? 'Morning' : 'Afternoon'} only</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
