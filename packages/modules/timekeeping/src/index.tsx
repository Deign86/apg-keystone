import { Button, EmptyState, Field, FieldMarks, FieldRow, FilterBar, FilterChips, Panel, Register, ScreenHeader, SectionLabel, SelectInput, Sheet, SheetActions, StatusPill, TextInput, Tip, useConfirm, type Column, type Refusal, type RowAction, type Tone } from '@keystone/ui';
import { useId, useState } from 'react';
import {
  changeEach, DASH, count, halfMonthOf, halfMonthsTo, isISODate, periodLabel, recordsOf, SERVICES, shortDate, today, weekdayLong, weekdayOf,
} from '@keystone/core';
import { useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { Clock } from 'lucide-react';
import {
  ASSIST_REASONS, attendanceCsv, boardOf, clearDay, clock12, dataOf, dayDocuments, dayDraftOf, daysOf, duration, employeeAttendance, hasCard, HOLIDAY_KINDS,
  ID, inToday, missingTimeOuts, narrowed, newHoliday, refersTo, remarksOf, removeCard, removeHoliday, saveDay, saveHoliday, setCard, SHOWS, TAG, tally,
  tapCard, timeIn, timekeepingFigure, timekeepingFinding, timekeepingStat, timeOut, type BoardRow, type DayDraft, type DayResult, type DayStatus,
  type Holiday, type HolidayDraft, type Show,
} from './rules';

const TONE: Record<DayStatus, Tone> = {
  'On time': 'good', Grace: 'good', Late: 'warn', 'Half day': 'warn', 'No time-out': 'bad', Absent: 'bad',
  Holiday: 'neutral', 'Rest day': 'neutral', 'Not in yet': 'neutral', Upcoming: 'neutral',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function Status({ day }: { day: DayResult }) {
  const label = day.status === 'Late' ? `Late ${duration(day.late)}` : day.status === 'Grace' ? 'On time (grace)' : day.status;

  return <StatusPill status={label} tone={TONE[day.status]} />;
}

/** Someone the person at the computer times in or out, because they have no card with them. */
type Assist = { emp: string; name: string; out: boolean };

function AssistForm({ assist, onDone }: { assist: Assist; onDone: () => void }) {
  const { run } = useKeystone();
  const [reason, setReason] = useState<string>(ASSIST_REASONS[0]);
  const [other, setOther] = useState('');
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const does = assist.out ? 'Time out' : 'Time in';

  const save = () => {
    const how = { via: 'Assisted' as const, why: reason === 'Other' ? other : reason };
    const r = run((s, c) => (assist.out ? timeOut : timeIn)(s, assist.emp, how, c));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form aria-label={`${does} ${assist.name}`} className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field label="Reason"><SelectInput value={reason} onChange={setReason} options={ASSIST_REASONS.map((r) => ({ value: r, label: r }))} /></Field>
        {reason === 'Other' && <Field name="why" label="What happened"><TextInput autoFocus value={other} onChange={setOther} /></Field>}
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">{does}</Button>
      </SheetActions>
    </form>
  );
}

function CardForm({ emp, name, onDone }: { emp: string; name: string; onDone: () => void }) {
  const { run } = useKeystone();
  const [card, setCardNo] = useState('');
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    const r = run((s, c) => setCard(s, emp, card, c));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form aria-label={`ID card of ${name}`} className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field name="card" label="Card number" hint="Tap the card on the reader, which types it here.">
          <TextInput autoFocus autoComplete="off" value={card} onChange={setCardNo} />
        </Field>
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save card</Button>
      </SheetActions>
    </form>
  );
}

/** Where employees tap: the reader types the card's number here and presses Enter. */
function TapPanel() {
  const { run } = useKeystone();
  const [card, setCardNo] = useState('');
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);

  const tap = () => {
    const r = run((s, c) => tapCard(s, card, c));

    setCardNo('');
    setSaid(r.ok ? { text: r.message, bad: false } : { text: r.error, bad: true });
  };

  return (
    <Panel className="mb-4">
      <form aria-label="Tap an ID card" className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); tap(); }}>
        <div className="w-[min(100%,320px)]">
          <Field label="ID card"><TextInput autoComplete="off" placeholder="Tap a card on the reader" value={card} onChange={setCardNo} /></Field>
        </div>
        <Button kind="primary" type="submit">Time in or out</Button>
        <p role="status" className={`m-0 flex min-h-9 min-w-0 flex-1 basis-60 items-center text-pretty ${said ? `text-base font-semibold ${said.bad ? 'text-bad' : 'text-ink'}` : 'text-[13px] text-ink-2'}`}>{said?.text ?? 'Tap once to time in and again to time out.'}</p>
      </form>
    </Panel>
  );
}

function DayForm({ draft, name, onDone }: { draft: DayDraft; name: string; onDone: () => void }) {
  const { run } = useKeystone();
  const [d, setD] = useState(draft);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    const r = run((s, c) => saveDay(s, d, c));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form aria-label={`Correct ${shortDate(d.date)}`} className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="m-0 text-[13px] text-ink-2">{name} · {shortDate(d.date)}</p>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow min={120}>
          <Field name="in" label="Time in" hint="24-hour, like 08:00"><TextInput autoFocus placeholder="08:00" value={d.in} onChange={(v) => setD({ ...d, in: v })} /></Field>
          <Field name="out" label="Time out" hint="24-hour, like 17:00"><TextInput placeholder="17:00" value={d.out} onChange={(v) => setD({ ...d, out: v })} /></Field>
        </FieldRow>
        <Field name="ot" label="Approved overtime (hours)" hint="Only what was approved; staying late alone is not overtime.">
          <TextInput placeholder="0" value={d.ot} onChange={(v) => setD({ ...d, ot: v })} />
        </Field>
        <Field name="note" label="Note" hint="Needed when a day is added by hand."><TextInput placeholder="Why it was corrected" value={d.note} onChange={(v) => setD({ ...d, note: v })} /></Field>
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save day</Button>
      </SheetActions>
    </form>
  );
}

function HolidayForm() {
  const { ctx, run } = useKeystone();
  const [h, setH] = useState<HolidayDraft>(() => newHoliday(ctx));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const add = () => {
    const r = run((s, c) => saveHoliday(s, h, c));
    setError(r.ok ? null : r);

    if (r.ok) setH(newHoliday(ctx));
  };

  return (
    <form aria-label="Add a holiday" className="mt-5 flex flex-col gap-4 border-t border-line pt-5" onSubmit={(e) => { e.preventDefault(); add(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow min={140}>
          <Field name="date" label="Date"><TextInput type="date" value={h.date} onChange={(date) => setH({ ...h, date })} /></Field>
          <Field name="name" label="Holiday"><TextInput placeholder="Bonifacio Day" value={h.name} onChange={(name) => setH({ ...h, name })} /></Field>
          <Field label="Kind" className="max-sm:col-span-full">
            <SelectInput value={h.kind} onChange={(k) => setH({ ...h, kind: k === 'Special' ? 'Special' : 'Regular' })} options={HOLIDAY_KINDS.map((k) => ({ value: k, label: k === 'Regular' ? 'Regular holiday' : 'Special non-working day' }))} />
          </Field>
        </FieldRow>
      </FieldMarks>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {error && <p id={said} role="alert" className="m-0 mr-auto text-[13px] text-bad">{error.error}</p>}
        <span className="mr-auto text-[13px] text-ink-2">{error ? '' : 'A regular holiday is paid when not worked; working a special day adds 30%, a regular one 100%.'}</span>
        <Button kind="primary" type="submit">Add holiday</Button>
      </div>
    </form>
  );
}

function Timekeeping() {
  const { state, ctx, run, files, notify } = useKeystone();
  const app = useModuleApp();
  const confirm = useConfirm();
  const employees = recordsOf(state, 'Employee');
  const t = today(ctx);
  const periods = halfMonthsTo(t, 6);
  const [emp, setEmp] = useState(() => employees[0]?.code ?? '');
  const [periodFrom, setPeriodFrom] = useState(() => halfMonthOf(t).from);
  const [correcting, setCorrecting] = useState<DayDraft | null>(null);

  const [date, setDate] = useState(t);
  const [show, setShow] = useState<Show>('Everyone');
  const [find, setFind] = useState('');
  const [assisting, setAssisting] = useState<Assist | null>(null);
  const [carding, setCarding] = useState<{ emp: string; name: string } | null>(null);

  const board = boardOf(state, ctx);
  const isToday = date === t;
  const dated = isToday || !isISODate(date) ? board : boardOf(state, ctx, date);
  const listed = narrowed(dated, show, find);
  const inNow = inToday(board);
  const notIn = board.filter((r) => r.day.status === 'Not in yet');
  const open = missingTimeOuts(state, ctx);
  const period = periods.find((p) => p.from === periodFrom) ?? periods[0];
  const shown = employees.find((e) => e.code === emp) ?? employees[0];
  const days = shown ? daysOf(state, shown.code, period.from, period.to, ctx) : [];
  const counted = shown ? tally(state, shown.code, period.from, period.to, ctx) : null;
  const holidays = dataOf(state).holidays;

  const toDirectory = (kind: 'primary' | 'secondary') => (app.has('directory') ? <Button size="sm" kind={kind} onClick={() => app.go('directory')}>Open the Directory</Button> : undefined);

  const askToClear = (rows: BoardRow[], done?: () => void) => confirm({
    title: rows.length === 1 ? `Clear ${rows[0].name}'s day?` : `Clear the day of ${count(rows.length, 'employee')}?`,
    body: `What is recorded on ${shortDate(date)} is removed: the times, any overtime and the note.`, confirm: 'Clear the day', danger: true, undoable: true,
    onConfirm: () => { if (run((s, c) => changeEach(s, rows.map((r) => r.emp), (x, code) => clearDay(x, code, date, c), (r) => (r.length === 1 ? `${shortDate(date)} cleared for ${rows[0].name}.` : `${shortDate(date)} cleared for ${count(r.length, 'employee')}.`))).ok) done?.(); },
  });

  // The byte order mark tells Excel the names are UTF-8.
  const exportCsv = () => files.save(`Attendance ${date}.csv`, new TextEncoder().encode(`\uFEFF${attendanceCsv(listed)}`), [{ name: 'CSV', extensions: ['csv'] }])
    .then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'));

  const line = !employees.length
    ? 'No employees in the Directory yet, so there is no time to keep.'
    : open.length
      ? timekeepingFinding(state, ctx)?.text
      : `${inNow.length} of ${count(board.length, 'employee')} timed in today.${notIn.length ? ` Not in yet: ${notIn.map((r) => r.name).join(', ')}.` : ''}`;

  const boardColumns: Column<BoardRow>[] = [
    { key: 'name', header: 'Employee', cell: (r) => <Tip text={`${r.name} · ${r.position}`} says="cut"><span>{r.name} <span className="text-ink-3">· {r.position}</span></span></Tip> },
    { key: 'in', header: 'Time in', width: 96, cell: (r) => <span className="tabular-nums">{clock12(r.day.record?.in ?? '')}</span> },
    { key: 'out', header: 'Time out', width: 96, cell: (r) => <span className="tabular-nums">{clock12(r.day.record?.out ?? '')}</span> },
    { key: 'status', header: 'Status', width: 180, cell: (r) => <Status day={r.day} /> },
    { key: 'remarks', header: 'Remarks', detail: true, stack: 'more', width: 200, cell: (r) => <Tip text={remarksOf(r.day)} says="cut"><span className="text-ink-2">{remarksOf(r.day) || DASH}</span></Tip> },
    {
      key: 'clock', header: 'Clock', width: 116, align: 'right', cell: (r) => {
        const rec = r.day.record;

        if (isToday && !rec?.in) return <Button size="sm" kind="secondary" aria-label={`Time in ${r.name}`} onClick={() => setAssisting({ emp: r.emp, name: r.name, out: false })}>Time in</Button>;

        if (isToday && !rec?.out) return <Button size="sm" aria-label={`Time out ${r.name}`} onClick={() => setAssisting({ emp: r.emp, name: r.name, out: true })}>Time out</Button>;

        if (date > t) return DASH;

        // Timed out by mistake, or too early: put right here, without looking for the day below.
        return <Button size="sm" kind="quiet" aria-label={`Correct ${r.name}'s day`} onClick={() => setCorrecting(dayDraftOf(state, r.emp, date))}>{rec?.in ? 'Correct…' : 'Add…'}</Button>;
      },
    },
  ];

  const dayColumns: Column<DayResult>[] = [
    { key: 'date', header: 'Date', width: 132, cell: (d) => <span className="tabular-nums">{WEEKDAYS[weekdayOf(d.date)]} · {shortDate(d.date).replace(/, \d{4}$/, '')}</span> },
    { key: 'in', header: 'In', width: 84, cell: (d) => <span className="tabular-nums">{clock12(d.record?.in ?? '')}</span> },
    { key: 'out', header: 'Out', width: 84, cell: (d) => <span className="tabular-nums">{clock12(d.record?.out ?? '')}</span> },
    { key: 'status', header: 'Status', width: 172, cell: (d) => <Status day={d} /> },
    { key: 'ot', header: 'OT', width: 56, stack: 'more', align: 'right', cell: (d) => (d.record?.ot ? `${d.record.ot} hr` : DASH) },
    { key: 'remarks', header: 'Remarks', stack: 'more', cell: (d) => <Tip text={remarksOf(d)} says="cut"><span className="text-ink-2">{remarksOf(d) || DASH}</span></Tip> },
  ];

  const holidayColumns: Column<Holiday>[] = [
    { key: 'date', header: 'Date', width: 120, cell: (h) => <span className="tabular-nums">{shortDate(h.date)}</span> },
    { key: 'name', header: 'Holiday', cell: (h) => h.name },
    { key: 'kind', header: 'Kind', width: 180, cell: (h) => <span className="text-ink-2">{h.kind === 'Regular' ? 'Regular holiday' : 'Special non-working day'}</span> },
  ];

  return (
    <>
      <ScreenHeader eyebrow="People" title="Timekeeping" line={line} />

      {employees.length > 0 && <TapPanel />}

      <Panel className="mb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <SectionLabel>{isToday ? 'Today' : 'Attendance'}</SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            {!isToday && <Button onClick={() => setDate(t)}>Back to today</Button>}
            <div className="w-44"><TextInput type="date" aria-label="Attendance of" value={date} onChange={setDate} /></div>
            <Button disabled={!listed.length} onClick={exportCsv}>Export CSV</Button>
          </div>
        </div>
        <p className="m-0 mb-3 text-[13px] text-ink-2">{isISODate(date) ? `${WEEKDAYS[weekdayOf(date)]} · ${shortDate(date)}` : weekdayLong(ctx.now())} · 8:00 AM to 5:00 PM · one 15-minute grace a week</p>
        <FilterBar chips={<FilterChips<Show> label="Show" value={show} onChange={setShow} options={SHOWS.map((x) => ({ value: x, label: x, count: narrowed(dated, x).length })).filter((o) => o.count > 0 || o.value === show || o.value === 'Everyone')} />}>
          <TextInput search aria-label="Find an employee" placeholder="Find an employee" value={find} onChange={setFind} />
        </FilterBar>
        <Register
          label={isToday ? 'Today' : 'Attendance'}
          columns={boardColumns}
          rows={listed}
          rowKey={(r) => r.emp}
          rowLabel={(r) => r.name}
          actions={(r) => [
            { label: r.day.record?.in ? 'Correct the day…' : 'Add the day by hand…', disabled: date > t, onSelect: () => setCorrecting(dayDraftOf(state, r.emp, date)) },
            { label: hasCard(state, r.emp) ? 'Replace ID card…' : 'Register ID card…', onSelect: () => setCarding({ emp: r.emp, name: r.name }) },
            {
              label: 'Take off ID card…', danger: true, disabled: !hasCard(state, r.emp),
              onSelect: () => confirm({ title: `Take off ${r.name}'s ID card?`, body: 'The card times nobody in until it is registered again.', confirm: 'Take off card', danger: true, undoable: true, onConfirm: () => run((s, c) => removeCard(s, r.emp, c)) }),
            },
            { label: 'Clear the day…', danger: true, disabled: !r.day.record, onSelect: () => askToClear([r]) },
          ]}
          bulk={(picked, clear): RowAction[] => {
            const on = picked.filter((r) => r.day.record);

            return [{ label: `Clear the day (${on.length})…`, danger: true, disabled: !on.length, onSelect: () => askToClear(on, clear) }];
          }}
          selectFirst
          empty={employees.length ? <EmptyState text="Nobody matches." /> : <EmptyState text="No employees in the Directory yet." action={toDirectory('primary')} />}
        />
      </Panel>

      <Panel className="mb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <SectionLabel>Daily time record</SectionLabel>
          <div className="flex flex-wrap gap-3">
            <div className="w-64"><SelectInput label="Employee" value={shown?.code ?? ''} onChange={setEmp} options={employees.map((e) => ({ value: e.code, label: e.name }))} /></div>
            <div className="w-48"><SelectInput label="Cut-off" value={period.from} onChange={setPeriodFrom} options={periods.map((p) => ({ value: p.from, label: periodLabel(p) }))} /></div>
          </div>
        </div>
        {shown && counted ? (
          <>
            <Register
              label="Daily time record"
              caption={`${shown.name}, ${periodLabel(period)}`}
              columns={dayColumns}
              rows={days}
              rowKey={(d) => d.date}
              opens={(d) => d.date <= t}
              onOpen={(d) => setCorrecting(dayDraftOf(state, shown.code, d.date))}
              empty={<EmptyState text="No days in this cut-off." />}
            />
            <p className="m-0 mt-3 border-t border-line pt-3 text-[13px] text-ink-2">
              {`${counted.worked} of ${count(counted.scheduled, 'working day')} worked so far · ${count(counted.absent, 'absence')} · ${count(counted.halfDays, 'half day')} · ${duration(counted.shortMinutes + (counted.halfDayMinutes ?? 0))} late or undertime · ${counted.overtimeHours} hr approved overtime. Open a past day to correct it.`}
            </p>
          </>
        ) : <EmptyState text="No employees in the Directory yet." action={toDirectory('secondary')} />}
      </Panel>

      <Panel>
        <SectionLabel className="mb-3">Holidays</SectionLabel>
        <Register
          label="Holidays"
          columns={holidayColumns}
          rows={holidays}
          rowKey={(h) => h.date}
          actions={(h) => [{
            label: 'Remove…', danger: true,
            onSelect: () => confirm({ title: `Remove ${h.name}?`, body: `${shortDate(h.date)} becomes an ordinary day for timekeeping and payroll.`, confirm: 'Remove holiday', danger: true, undoable: true, onConfirm: () => run((s, c) => removeHoliday(s, h.date, c)) }),
          }]}
          bulk={(picked, clear): RowAction[] => [{
            label: `Remove (${picked.length})…`, danger: true,
            onSelect: () => confirm({
              title: `Remove ${count(picked.length, 'holiday')}?`, body: `${picked.map((h) => h.name).join(', ')}: each becomes an ordinary day for timekeeping and payroll.`, confirm: 'Remove holidays', danger: true, undoable: true,
              onConfirm: () => { if (run((s, c) => changeEach(s, picked.map((h) => h.date), (x, date) => removeHoliday(x, date, c), (r) => `${count(r.length, 'holiday')} removed.`)).ok) clear(); },
            }),
          }]}
          empty={<EmptyState text="No holidays set. Add the ones the office observes." />}
        />
        <HolidayForm />
      </Panel>

      <Sheet open={assisting !== null} onOpenChange={(o) => !o && setAssisting(null)} title={assisting ? `${assisting.out ? 'Time out' : 'Time in'} ${assisting.name}` : 'Time in'} description="Without their ID card, now. The day is marked assisted, with the reason and who did it.">
        {assisting && <AssistForm key={assisting.emp} assist={assisting} onDone={() => setAssisting(null)} />}
      </Sheet>

      <Sheet open={carding !== null} onOpenChange={(o) => !o && setCarding(null)} title={carding ? `ID card of ${carding.name}` : 'ID card'} description="The card they tap to time in and out. It replaces any card they had.">
        {carding && <CardForm key={carding.emp} emp={carding.emp} name={carding.name} onDone={() => setCarding(null)} />}
      </Sheet>

      <Sheet open={correcting !== null} onOpenChange={(o) => !o && setCorrecting(null)} title="Correct a day" description="A forgotten time-in or time-out, approved overtime, or a note. Clear every field to remove the day.">
        {correcting && <DayForm key={`${correcting.emp}-${correcting.date}`} draft={correcting} name={employees.find((e) => e.code === correcting.emp)?.name ?? correcting.emp} onDone={() => setCorrecting(null)} />}
      </Sheet>
    </>
  );
}

export const timekeepingModule: ModuleDef = {
  id: ID,
  title: 'Timekeeping',
  blurb: 'Employees time in and out here; late, half days, holidays and the weekly grace are counted for payroll.',
  order: 7,
  reads: ['dtr', 'dir'],
  section: 'people',
  icon: Clock,
  onHome: true,
  stat: timekeepingStat,
  figure: timekeepingFigure,
  finding: timekeepingFinding,
  documents: dayDocuments,
  refersTo,
  logTags: { [TAG]: 'Timekeeping' },
  provides: { [SERVICES.employeeAttendance]: employeeAttendance },
  Screen: Timekeeping,
};
