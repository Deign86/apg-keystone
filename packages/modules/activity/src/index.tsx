import { Button, EmptyState, Field, FilterBar, FilterChips, Pager, pageOf, Panel, ScreenHeader, TextInput, useLook } from '@keystone/ui';
import { useState } from 'react';
import { count, lastEntryDate } from '@keystone/core';
import { useKeystone, Feed, type ModuleDef } from '@keystone/kit';
import { History } from 'lucide-react';

/** The fewest entries a page of the log holds: each is one line, so it shows more than a register does. */
const PAGE = 25;

function Activity() {
  const { state, registry } = useKeystone();
  // Filters come from the installed modules' log tags, plus "Other" for entries written
  // by modules this build does not have.
  const known = Object.fromEntries(registry.modules.flatMap((m) => Object.entries(m.logTags ?? {})));
  const hasOther = state.log.some((e) => !(e.mod in known));
  const [mod, setMod] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const written = new Set(state.log.map((e) => e.mod));

  // Only screens with something in the log, and the one picked, so no choice leads nowhere.
  const filters = [
    { value: 'all', label: 'All' },
    ...Object.entries(known).filter(([id]) => written.has(id) || id === mod).map(([value, label]) => ({ value, label })),
    ...(hasOther ? [{ value: 'other', label: 'Other' }] : []),
  ];

  const q = query.trim().toLowerCase();
  const shown = state.log.filter((e) => (mod === 'all' || e.mod === mod || (mod === 'other' && !(e.mod in known))) && (!q || e.text.toLowerCase().includes(q)));
  const at = pageOf(shown.length, Math.max(PAGE, Number(useLook().rows)), page);
  const picked = filters.find((f) => f.value === mod)?.label;

  // Another choice or search starts from its first page.
  const show = (id: string) => { setMod(id); setPage(0); };
  const search = (text: string) => { setQuery(text); setPage(0); };

  return (
    <>
      <ScreenHeader
        eyebrow="Audit trail"
        title="Activity Log"
        line={state.log.length ? `${count(state.log.length, 'entry', 'entries')}. The last was on ${lastEntryDate(state)}.` : 'Every save, approval and issuance will be listed here.'}
      />
      <FilterBar chips={<FilterChips label="Module" value={mod} onChange={show} options={filters} />}>
        <div className="md:w-64">
          <Field label="Search the log" className="sr-only-label">
            <TextInput search placeholder="A number, a name, a word" value={query} onChange={search} />
          </Field>
        </div>
      </FilterBar>
      <Panel aria-label="Entries">
        {shown.length || (!q && mod === 'all') ? <Feed entries={shown.slice(at.first, at.end)} /> : (
          <EmptyState
            text={q ? `Nothing matches “${query}”${mod === 'all' ? '' : ` in ${picked}`}.` : `Nothing in the log for ${picked} yet.`}
            action={q ? <Button size="sm" onClick={() => search('')}>Clear search</Button> : <Button size="sm" onClick={() => show('all')}>Show all</Button>}
          />
        )}
        {at.pages > 1 && <Pager label="Entries" at={at} total={shown.length} onPage={setPage} />}
      </Panel>
    </>
  );
}

export const activityModule: ModuleDef = {
  id: 'activity',
  title: 'Activity Log',
  blurb: 'Every save, approval, and issuance across the terminal, kept as the audit trail.',
  order: 6,
  icon: History,
  onHome: true,
  stat: (s) => ['Last entry', lastEntryDate(s)],
  Screen: Activity,
};
