import { Button, EmptyState, Field, FieldRow, Panel, SelectInput, TextArea, TextInput, type Refusal } from '@keystone/ui';
import { useRef, useState } from 'react';
import { addDays, companyOf, count, isISODate, SERVICES, shortDate, today, type ISODate } from '@keystone/core';
import { FormCard, printElement, savePdf, saveWord, useDraft, useKeystone, useModuleApp, Workspace, type WordDocument } from '@keystone/kit';
import { asWord, schoolWord, turnoverWord } from './documents';
import { SchoolReportPaper } from './SchoolReportPaper';
import { TurnoverPaper } from './TurnoverPaper';
import {
  editSchoolDay, editSchoolWeek, fullDate, ID, loggedPeople, nextRowId, personKey, saveTurnover, savedTurnover, schoolFile, schoolFromLogs, schoolParagraphs,
  schoolReport, schoolWeekFromLogs, turnoverDraftOf, turnoverFile, turnoverFromLogs, turnoverFromLogsAgain, workweekOf, type Logged, type TurnoverDraft,
} from './rules';

// The weekly school report and the intern turnover document (docs/adr/0066): each a form beside its paper, for one
// intern with logs, to print or save as a PDF.

const WHO_SCHOOL = `${ID}.school.who`;
const WHO_TURNOVER = `${ID}.turnover.who`;

const personOption = (p: Logged) => ({ value: p.key, label: p.idNo ? `${p.who} · ${p.idNo}` : p.who });

/** Exports a paper as a PDF, or its document as a Word file, and says where it went. */
function useExport() {
  const { notify, files } = useKeystone();
  const said = (p: Promise<string | null>) => p.then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'));

  return {
    pdf: (paper: HTMLElement | null, name: string) => paper && said(savePdf(paper, name, files)),
    word: (doc: WordDocument, name: string) => said(saveWord(doc, name, files)),
  };
}

const nobody = <Panel><EmptyState text="Nobody is logged yet. The reports are written from the interns' logs on the Day tab." /></Panel>;

export function SchoolView() {
  const { state, ctx, run } = useKeystone();
  const people = loggedPeople(state);
  const week = workweekOf(today(ctx));
  const lastWeek = workweekOf(addDays(week.from, -7));
  const [picked, setPicked] = useDraft<string>(WHO_SCHOOL, () => people[0]?.key ?? '');
  const [from, setFrom] = useDraft<ISODate>(`${ID}.school.from`, () => week.from);
  const [to, setTo] = useDraft<ISODate>(`${ID}.school.to`, () => week.to);
  const [weekly, setWeekly] = useDraft<boolean>(`${ID}.school.weekly`, () => false);
  const paper = useRef<HTMLElement>(null);
  const exportAs = useExport();
  const key = people.some((p) => p.key === picked) ? picked : people[0]?.key ?? '';
  const report = schoolReport(state, key, from, to);

  if (!people.length) return nobody;

  const form = (
    <FormCard
      eyebrow="Weekly school report"
      title={report.who}
      onSubmit={() => paper.current && printElement(paper.current)}
      actions={<>
        <Button onClick={() => exportAs.word(schoolWord(report, weekly, companyOf(state)), asWord(schoolFile(report)))}>Export Word</Button>
        <Button onClick={() => exportAs.pdf(paper.current, schoolFile(report))}>Export PDF</Button>
        <Button kind="primary" type="submit">Print</Button>
      </>}
    >
      <Field label="Intern"><SelectInput value={key} onChange={setPicked} options={people.map(personOption)} /></Field>
      <FieldRow>
        <Field name="from" label="From"><TextInput type="date" value={from} onChange={(v) => isISODate(v) && setFrom(v)} /></Field>
        <Field name="to" label="To"><TextInput type="date" value={to} onChange={(v) => isISODate(v) && setTo(v)} /></Field>
      </FieldRow>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { setFrom(week.from); setTo(week.to); }}>This week</Button>
        <Button size="sm" onClick={() => { setFrom(lastWeek.from); setTo(lastWeek.to); }}>Last week</Button>
      </div>
      <Field label="Written as">
        <SelectInput value={weekly ? 'weekly' : 'daily'} onChange={(v) => setWeekly(v === 'weekly')} options={[{ value: 'daily', label: 'Day by day' }, { value: 'weekly', label: 'The week in one paragraph' }]} />
      </Field>
      <p className="m-0 text-[13px] text-ink-2">{`${count(report.listings, 'listing')} and ${count(report.inquiries, 'inquiry', 'inquiries')} in ${report.period || 'these days'}.`}</p>

      {weekly ? (
        <>
          <Field label="The week" hint={report.summaryEdited ? 'As you wrote it.' : 'Written from the logs. Change anything; it is kept as you type.'}>
            <TextArea rows={8} value={report.summary} onChange={(v) => run((s) => editSchoolWeek(s, key, from, to, v))} />
          </Field>
          {report.summaryEdited && <div><Button size="sm" onClick={() => run((s) => schoolWeekFromLogs(s, key, from, to))}>Write it again from the logs</Button></div>}
        </>
      ) : (
        <>
          {report.days.map((d) => (
            <Field key={d.date} label={`${d.day}, ${fullDate(d.date)}`} hint={d.edited ? 'As you wrote it.' : undefined}>
              <TextArea rows={d.text.trim() ? 4 : 2} value={d.text} onChange={(v) => run((s) => editSchoolDay(s, key, d.date, v))} />
            </Field>
          ))}
          {!report.days.length && <p className="m-0 text-[13px] text-ink-2">No weekdays between these dates.</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => run((s) => schoolParagraphs(s, key, from, to))}>Write as paragraphs</Button>
            {report.days.some((d) => d.edited) && <Button size="sm" onClick={() => run((s) => schoolFromLogs(s, key, from, to))}>Back to the logs' bullets</Button>}
          </div>
        </>
      )}
    </FormCard>
  );

  return <Workspace form={form} preview={<SchoolReportPaper ref={paper} report={report} company={companyOf(state)} weekly={weekly} />} previewTitle="Weekly school report" previewNote="Updates as you type" />;
}

/** The turnover form's work, for the intern it is about. */
type Editing = { key: string; draft: TurnoverDraft } | null;

export function TurnoverView() {
  const { state, run } = useKeystone();
  const app = useModuleApp();
  const people = loggedPeople(state);
  const roster = app.service(SERVICES.internRoster)?.onOjt(state) ?? [];
  const [picked, setPicked] = useDraft<string>(WHO_TURNOVER, () => people[0]?.key ?? '');
  const [editing, setEditing] = useDraft<Editing>(`${ID}.turnover.draft`, () => null);
  const [error, setError] = useState<Refusal | null>(null);
  const paper = useRef<HTMLElement>(null);
  const exportAs = useExport();
  const key = people.some((p) => p.key === picked) ? picked : people[0]?.key ?? '';
  const role = roster.find((r) => personKey({ who: r.name, idNo: r.idNo }) === key)?.role ?? '';
  const kept = savedTurnover(state, key);
  const draft = editing?.key === key ? editing.draft : turnoverDraftOf(state, key, role);
  const fromLogs = turnoverFromLogs(state, key, role);
  const names = [...new Set([...roster.map((r) => r.name), ...people.map((p) => p.who)])].sort((a, b) => a.localeCompare(b));
  const set = (d: TurnoverDraft) => setEditing({ key, draft: d });
  const setRow = (i: number, change: Partial<TurnoverDraft['rows'][number]>) => set({ ...draft, rows: draft.rows.map((r, j) => (j === i ? { ...r, ...change } : r)) });

  if (!people.length) return nobody;

  const save = () => {
    const r = run((s, c) => saveTurnover(s, key, draft, c));
    setError(r.ok ? null : r);

    if (r.ok) setEditing(null);
  };

  // Lets go of what was typed, and of the saved turnover, so it is worked out from the logs again.
  const again = () => {
    setError(null);
    setEditing(null);

    if (kept) run((s) => turnoverFromLogsAgain(s, key));
  };

  const form = (
    <FormCard
      eyebrow="Intern turnover document"
      title={draft.fullName || 'Turnover'}
      onSubmit={save}
      error={error}
      actions={<>
        <Button onClick={() => paper.current && printElement(paper.current)}>Print</Button>
        <Button onClick={() => exportAs.pdf(paper.current, turnoverFile(draft))}>Export PDF</Button>
        <Button onClick={() => exportAs.word(turnoverWord(draft, companyOf(state)), asWord(turnoverFile(draft)))}>Export Word</Button>
        {(kept || editing) && <Button onClick={again}>Start again from the logs</Button>}
        <Button kind="primary" type="submit">Save turnover</Button>
      </>}
    >
      <Field label="Intern"><SelectInput value={key} onChange={(v) => { setError(null); setPicked(v); }} options={people.map(personOption)} /></Field>
      <p className="m-0 text-[13px] text-pretty text-ink-2">
        {kept
          ? `Saved ${shortDate(kept.at.slice(0, 10))}${kept.by ? ` by ${kept.by}` : ''}.`
          : `Worked out from ${count(fromLogs.logs, 'log')} (${fromLogs.period}), ${fromLogs.kept} of them past routine work. Change anything, then save it.`}
      </p>
      <FieldRow>
        <Field name="fullName" label="Name as it prints"><TextInput capitalize value={draft.fullName} onChange={(fullName) => set({ ...draft, fullName })} /></Field>
        <Field name="role" label="Role"><TextInput value={draft.role} onChange={(r) => set({ ...draft, role: r })} /></Field>
      </FieldRow>
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="mb-1 text-[13px] font-medium text-ink">Job tasks to hand over</legend>
        {draft.rows.map((r, i) => (
          <div key={r.id} className="flex flex-col gap-2 border-t border-line pt-3">
            <Field name={`rows.${i}.jobTask`} label={`Job task ${i + 1}`} hint={i === 0 ? 'Put words between **double asterisks** to print them in bold.' : undefined}>
              <TextArea rows={3} value={r.jobTask} onChange={(jobTask) => setRow(i, { jobTask })} />
            </Field>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <Field label={`Turned over to, job task ${i + 1}`}><TextInput capitalize value={r.turnoverTo} suggestions={names} onChange={(turnoverTo) => setRow(i, { turnoverTo })} /></Field>
              </div>
              <Button kind="quiet" aria-label={`Remove job task ${i + 1}`} onClick={() => set({ ...draft, rows: draft.rows.filter((_, j) => j !== i) })}>Remove</Button>
            </div>
          </div>
        ))}
        <div><Button size="sm" onClick={() => set({ ...draft, rows: [...draft.rows, { id: nextRowId(draft.rows), jobTask: '', turnoverTo: '' }] })}>Add a job task</Button></div>
      </fieldset>
    </FormCard>
  );

  return <Workspace form={form} preview={<TurnoverPaper ref={paper} turnover={draft} company={companyOf(state)} />} previewTitle="Intern turnover document" previewNote={kept && !editing ? 'As saved' : 'Updates as you type'} />;
}
