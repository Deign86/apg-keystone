import {
  Button, Checkbox, EmptyState, Field, FieldMarks, FieldRow, FigureStrip, Panel, ScreenHeader, SectionLabel, SelectInput, Sheet, SheetActions, Tabs, TextArea, TextInput,
  useConfirm, type Refusal,
} from '@keystone/ui';
import { useId, useMemo, useRef, useState } from 'react';
import { addDays, companyOf, count, isISODate, SERVICES, today, type ISODate } from '@keystone/core';
import { FormCard, printElement, savePdf, saveWord, useDraft, useKeystone, useModuleApp, Workspace, type ModuleDef } from '@keystone/kit';
import { ChevronLeft, ChevronRight, ClipboardList } from 'lucide-react';
import { asWord, progressWord } from './documents';
import { ProgressPaper } from './ProgressPaper';
import { SchoolView, TurnoverView } from './reports';
import {
  addPeople, addTask, dayDocuments, dayLabel, dayOf, editTask, ID, loggedWork, monthLabel, monthTotals, peopleOf, personKey, progressFigure, progressLine,
  progressStat, removePerson, removeTask, reportFile, reportOf, reportPeriod, SCOPES, setCount, setStatus, STATUSES, TAG, taskDraftOf, toggleCheck,
  type PersonDay, type Scope, type Task, type TaskDraft,
} from './rules';

/** The screen's tabs: the day's log, the progress report, the weekly school report and the turnover document. */
type View = 'day' | 'report' | 'school' | 'turnover';

const VIEW = `${ID}.view`;
const DAY = `${ID}.day`;

const isScope = (v: string): v is Scope => SCOPES.some((s) => s.value === v);

/** Steps a count down or up, by one; it never goes below 0. */
function Counter({ label, who, value, onChange }: { label: 'Listings' | 'Inquiries'; who: string; value: number; onChange: (n: number) => void }) {
  const one = label === 'Listings' ? 'listing' : 'inquiry';

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={`${label} for ${who}`}>
      <span className="w-[68px] text-[13px] text-ink-2">{label}</span>
      <Button size="sm" aria-label={`One ${one} fewer for ${who}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>−</Button>
      <output className="w-8 text-center font-display text-[15px] tabular-nums text-ink">{value}</output>
      <Button size="sm" aria-label={`One more ${one} for ${who}`} onClick={() => onChange(value + 1)}>+</Button>
    </div>
  );
}

/** The form for a new task, or for changing one: its description, time and checklist. */
function TaskForm({ date, who, task, onDone }: { date: ISODate; who: PersonDay; task?: Task; onDone: () => void }) {
  const { run } = useKeystone();
  const confirm = useConfirm();
  const [d, setD] = useState<TaskDraft>(() => (task ? taskDraftOf(task) : { task: '', time: '', checklist: [], more: '' }));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    const r = task ? run((s) => editTask(s, date, task.id, d)) : run((s) => addTask(s, date, who.key, [d.task, d.more].filter((x) => x.trim()).join('\n')));
    setError(r.ok ? null : r);

    if (r.ok) onDone();
  };

  const remove = () => task && confirm({
    title: 'Remove this task?',
    body: `“${task.task}” comes off ${who.who}'s ${dayLabel(date)}${task.checklist.length ? `, with its checklist of ${task.checklist.length}` : ''}.${who.tasks.length === 1 ? ` It is their only task, so ${who.who} comes off the day too.` : ''}`,
    confirm: 'Remove task', danger: true,
    onConfirm: () => { if (run((s) => removeTask(s, date, task.id)).ok) onDone(); },
  });

  return (
    <form aria-label={task ? `Change the task for ${who.who}` : `Add a task for ${who.who}`} className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field name="task" label="Task" hint={task ? undefined : 'What they did. Paste several lines and the rest become its checklist.'}>
          {task ? <TextInput autoFocus value={d.task} onChange={(v) => setD({ ...d, task: v })} /> : <TextArea value={d.task} onChange={(v) => setD({ ...d, task: v })} />}
        </Field>
        {task && (
          <>
            <Field name="time" label="Time" hint="As you write it: 9:00 AM - 12:00 PM.">
              <TextInput value={d.time} onChange={(v) => setD({ ...d, time: v })} />
            </Field>
            {d.checklist.length > 0 && (
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1.5 text-[13px] font-medium text-ink">Checklist</legend>
                {d.checklist.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Checkbox checked={c.done} onChange={(done) => setD({ ...d, checklist: d.checklist.map((x, j) => (j === i ? { ...x, done } : x)) })}>
                      <span className="sr-only">Done</span>
                    </Checkbox>
                    <TextInput aria-label={`Checklist item ${i + 1}`} value={c.text} onChange={(text) => setD({ ...d, checklist: d.checklist.map((x, j) => (j === i ? { ...x, text } : x)) })} />
                    <Button size="sm" kind="quiet" aria-label={`Remove checklist item ${i + 1}`} onClick={() => setD({ ...d, checklist: d.checklist.filter((_, j) => j !== i) })}>Remove</Button>
                  </div>
                ))}
              </fieldset>
            )}
            <Field name="check" label="Add to the checklist" hint="One item per line.">
              <TextArea rows={2} value={d.more} onChange={(more) => setD({ ...d, more })} />
            </Field>
          </>
        )}
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-bad">{error.error}</p>}
        {task && <Button kind="danger" onClick={remove}>Remove task</Button>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">{task ? 'Save task' : 'Add task'}</Button>
      </SheetActions>
    </form>
  );
}

/** One intern's day: each task with its status and checklist, the listing work with its counts. */
function PersonCard({ date, person, onTask }: { date: ISODate; person: PersonDay; onTask: (t?: Task) => void }) {
  const { run } = useKeystone();
  const confirm = useConfirm();

  const off = () => {
    const take = () => run((s, c) => removePerson(s, date, person.key, c));

    if (!loggedWork(person)) take();
    else confirm({ title: `Take ${person.who} off ${dayLabel(date)}?`, body: `Their ${count(person.tasks.length, 'task')} on the day come off with them.`, confirm: 'Take off the day', danger: true, onConfirm: take });
  };

  return (
    <Panel as="section" aria-label={person.who} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="m-0 font-display text-[15px] font-semibold text-ink">
          {person.who}{person.idNo && <span className="ml-2 text-[13px] font-normal text-ink-3 tabular-nums">{person.idNo}</span>}
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" kind="quiet" onClick={off}>Take off the day</Button>
          <Button size="sm" onClick={() => onTask()}>Add a task</Button>
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {person.tasks.map((t, i) => (
          <li key={t.id} className="flex flex-col gap-2 border-t border-line pt-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="m-0 min-w-0 flex-1 text-[13.5px] text-pretty text-ink max-sm:basis-full">
                {t.task}{t.time && <span className="ml-2 text-[13px] whitespace-nowrap text-ink-2 tabular-nums">{t.time}</span>}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-[150px]">
                  <SelectInput label={`Status of ${t.task}`} value={t.status} onChange={(v) => run((s) => setStatus(s, date, t.id, STATUSES.find((x) => x === v) ?? 'In progress'))} options={STATUSES.map((x) => ({ value: x, label: x }))} />
                </div>
                <Button size="sm" aria-label={`Change ${t.task}`} onClick={() => onTask(t)}>Change</Button>
              </div>
            </div>
            {i === 0 && (
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <Counter label="Listings" who={person.who} value={t.listings} onChange={(n) => run((s) => setCount(s, date, t.id, 'listings', n))} />
                <Counter label="Inquiries" who={person.who} value={t.inquiries} onChange={(n) => run((s) => setCount(s, date, t.id, 'inquiries', n))} />
              </div>
            )}
            {t.checklist.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 pl-1">
                {t.checklist.map((c, k) => (
                  <li key={k}><Checkbox checked={c.done} onChange={() => run((s) => toggleCheck(s, date, t.id, k))}>{c.text}</Checkbox></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Adds the interns present: picked from those on OJT in Interns, or a name typed. */
function AddPeople({ date, present }: { date: ISODate; present: Set<string> }) {
  const { state, run } = useKeystone();
  const app = useModuleApp();
  const roster = app.service(SERVICES.internRoster)?.onOjt(state);
  const free = (roster ?? []).filter((i) => !present.has(personKey({ who: i.name, idNo: i.idNo })) && !present.has(i.name.toUpperCase()));
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const chosen = free.filter((i) => picked.includes(i.name));

  const add = (people: { who: string; idNo?: string }[]) => {
    if (run((s, c) => addPeople(s, date, people, c)).ok) { setPicked([]); setTyped(''); }
  };

  return (
    <Panel className="flex flex-col gap-3">
      <SectionLabel>Interns present</SectionLabel>
      {!roster && <p className="m-0 text-[13px] text-pretty text-ink-2">Interns is not installed, so type the name of each intern present.</p>}
      {roster && !roster.length && (
        <p className="m-0 text-[13px] text-pretty text-ink-2">
          Nobody is on OJT in Interns. Type a name, or add the interns there first.
          {app.has('interns') && <Button size="sm" className="ml-2" onClick={() => app.go('interns')}>Open Interns</Button>}
        </p>
      )}
      {roster && roster.length > 0 && !free.length && <p className="m-0 text-[13px] text-ink-2">Everyone on OJT is on {dayLabel(date)}.</p>}
      {free.length > 0 && (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
            {free.map((i) => (
              <Checkbox key={i.name} checked={picked.includes(i.name)} onChange={(on) => setPicked(on ? [...picked, i.name] : picked.filter((n) => n !== i.name))}>{i.name}</Checkbox>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" disabled={!chosen.length} onClick={() => add(chosen.map((i) => ({ who: i.name, idNo: i.idNo })))}>
              {chosen.length ? `Add ${count(chosen.length, 'intern')}` : 'Add the interns ticked'}
            </Button>
            <Button onClick={() => setPicked(picked.length === free.length ? [] : free.map((i) => i.name))}>{picked.length === free.length ? 'Untick all' : 'Tick all'}</Button>
          </div>
        </>
      )}
      <form className="flex flex-wrap items-end gap-2" aria-label="Add someone by name" onSubmit={(e) => { e.preventDefault(); add([{ who: typed }]); }}>
        <div className="min-w-[200px] flex-1">
          <Field label="Someone else">
            <TextInput capitalize value={typed} onChange={setTyped} />
          </Field>
        </div>
        <Button type="submit">Add</Button>
      </form>
    </Panel>
  );
}

function DayView() {
  const { state, ctx } = useKeystone();
  const [date, setDate] = useDraft<ISODate>(DAY, () => today(ctx));
  const [editing, setEditing] = useState<{ person: PersonDay; task?: Task } | null>(null);
  const people = peopleOf(dayOf(state, date));
  const m = monthTotals(state, date);
  const present = useMemo(() => new Set(people.flatMap((p) => [p.key, p.who.toUpperCase()])), [people]);
  const shown = editing && people.find((p) => p.key === editing.person.key);

  return (
    <div className="flex flex-col gap-4">
      {/* One row: the day, a step either way, and its name. */}
      <div className="flex flex-wrap items-center gap-2">
        <Button aria-label="The day before" className="w-9 px-0" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={16} aria-hidden="true" /></Button>
        <div className="w-[160px] max-sm:flex-1">
          <Field label="Day" className="sr-only-label"><TextInput type="date" value={date} onChange={(v) => isISODate(v) && setDate(v)} /></Field>
        </div>
        <Button aria-label="The day after" className="w-9 px-0" onClick={() => setDate(addDays(date, 1))}><ChevronRight size={16} aria-hidden="true" /></Button>
        {date !== today(ctx) && <Button onClick={() => setDate(today(ctx))}>Today</Button>}
        <p className="m-0 ml-1 font-display text-[15px] font-semibold text-ink">{dayLabel(date)}</p>
      </div>

      <FigureStrip figures={[
        { label: `Listings, ${monthLabel(date)}`, value: String(m.listings), caption: m.topLister ? `Most: ${m.topLister}` : 'None found yet' },
        { label: `Inquiries, ${monthLabel(date)}`, value: String(m.inquiries), caption: m.topInquirer ? `Most: ${m.topInquirer}` : 'None found yet' },
        { label: 'Tasks logged', value: String(m.tasks), caption: `On ${count(m.days.length, 'day')} this month` },
      ]} />

      <AddPeople date={date} present={present} />

      {people.length === 0
        ? <Panel><EmptyState text={`Nobody is logged on ${dayLabel(date)}. Add the interns present.`} /></Panel>
        : people.map((p) => <PersonCard key={p.key} date={date} person={p} onTask={(task) => setEditing({ person: p, task })} />)}

      <Sheet
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.task ? 'Change a task' : `A task for ${editing?.person.who ?? ''}`}
        description={dayLabel(date)}
      >
        {editing && shown && <TaskForm key={editing.task?.id ?? 'new'} date={date} who={shown} task={editing.task && shown.tasks.find((t) => t.id === editing.task?.id)} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  );
}

function ReportView() {
  const { state, ctx, notify, files } = useKeystone();
  const [scope, setScope] = useState<Scope>('day');
  const [date, setDate] = useDraft<ISODate>(DAY, () => today(ctx));
  const paper = useRef<HTMLElement>(null);
  const period = reportPeriod(date, scope);
  const report = reportOf(state, period);

  const form = (
    <FormCard
      eyebrow="Progress report"
      title={period.label}
      onSubmit={() => paper.current && printElement(paper.current)}
      actions={<>
        <Button onClick={() => paper.current && savePdf(paper.current, reportFile(period), files).then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'))}>Export PDF</Button>
        <Button onClick={() => saveWord(progressWord(report, companyOf(state)), asWord(reportFile(period)), files).then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'))}>Export Word</Button>
        <Button kind="primary" type="submit">Print</Button>
      </>}
    >
      <FieldRow>
        <Field label="Report"><SelectInput value={scope} onChange={(v) => isScope(v) && setScope(v)} options={SCOPES.map((s) => ({ value: s.value, label: s.label }))} /></Field>
        <Field label={scope === 'day' ? 'Day' : scope === 'week' ? 'A day in the week' : 'A day in the month'}>
          <TextInput type="date" value={date} onChange={(v) => isISODate(v) && setDate(v)} />
        </Field>
      </FieldRow>
      <p className="m-0 text-[13px] text-ink-2">{report.tasks ? `${count(report.tasks, 'task')} on ${count(report.days.length, 'day')}.` : `Nothing was logged for ${period.label}.`}</p>
    </FormCard>
  );

  return <Workspace form={form} preview={<ProgressPaper ref={paper} report={report} company={companyOf(state)} />} previewTitle="Daily progress report" previewNote="As logged" />;
}

function DailyProgress() {
  const { state, ctx } = useKeystone();
  const [view, setView] = useDraft<View>(VIEW, () => 'day');

  return (
    <>
      <ScreenHeader eyebrow="People" title="Daily Progress Report" line={progressLine(state, ctx)} />
      <Tabs<View>
        label="Daily progress report"
        value={view}
        onChange={setView}
        tabs={[
          { value: 'day', label: 'Day', panel: <DayView /> },
          { value: 'report', label: 'Progress report', panel: <ReportView /> },
          { value: 'school', label: 'School report', panel: <SchoolView /> },
          { value: 'turnover', label: 'Turnover', panel: <TurnoverView /> },
        ]}
      />
    </>
  );
}

export const dailyProgressModule: ModuleDef = {
  id: ID,
  title: 'Daily Progress Report',
  blurb: 'What each intern did each day: their tasks, listings and inquiries, the progress report, school reports and turnovers.',
  // After Interns, whose interns it logs.
  order: 8.6,
  section: 'people',
  icon: ClipboardList,
  onHome: true,
  stat: progressStat,
  figure: progressFigure,
  logTags: { [TAG]: 'Daily progress' },
  documents: dayDocuments,
  Screen: DailyProgress,
};
