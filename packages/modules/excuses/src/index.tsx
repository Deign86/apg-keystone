import { Button, cn, EmptyState, Field, FieldRow, FormSection, Panel, Register, ScreenHeader, SelectInput, Sheet, StatusPill, Tabs, TextArea, TextInput, Tip, useConfirm, type Column, type Refusal } from '@keystone/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { companyOf, SERVICES, shortDate, signerOf, today, type Departments } from '@keystone/core';
import {
  Fills, FormCard, PaperActions, SaveDraftButton, SavedDrafts, SignaturePad, useDraft, useKeystone, useModuleApp, useSavedDrafts, Workspace, type ModuleDef,
} from '@keystone/kit';
import { CalendarOff } from 'lucide-react';
import { Calendar } from './Calendar';
import { LetterPaper } from './LetterPaper';
import { OfficeForm } from './OfficeForm';
import { OriginalView, PickOriginal } from './Original';
import { LetterWords } from './LetterWords';
import { Others } from './Others';
import { CATEGORIES } from './reason-kind';
import { Review } from './Review';
import {
  ACCOUNTS_UNREAD, addressedTo, answerLine, answerRefusal, APPROVER, approves, blankOther, daysText, deleteLetter, deletes, departmentFor, departmentsOf, HALF_HOURS, hasKept, ID, isGroup, letterDocuments, letterDraftBlank, letterDraftFrom, letterDraftOf,
  letterDraftTitle, letterLock, letterOf, letterPreview, lettersFinding, lettersLine, lettersOf, lettersWaiting, lettersWithHr, kindOf, monthOf, movedDays, names, newLetter, officeOf, pdfName, prints, REASON_LEAST, REASON_MOST, reasonText,
  sendLetter, sentLetter, setsOffice, statusTone, TAG, waitingLetters, whatTheyAre, whenText, whose, withdrawLetter, withKind,
  type Known, type Letter, type LetterDraft, type Signing, type Span, type Status,
} from './rules';

/** The form's draft key; Overview's "New excuse letter" sets it through ModuleApp.setDraft. */
const DRAFT = `${ID}.draft`;

type View = 'review' | 'register' | 'calendar' | 'entry';

const VIEW = `${ID}.view`;

/** The waiting letter HR looks at. */
const PICKED = `${ID}.picked`;

/** The month the calendar shows. */
const MONTH = `${ID}.month`;

const KINDS = [{ value: 'intern', label: 'Intern' }, { value: 'employee', label: 'Employee' }];
const SPANS = [{ value: 'full', label: 'A whole day' }, { value: 'half', label: 'Half a day' }, { value: 'multi', label: 'Several days' }] satisfies { value: Span; label: string }[];
const FOR = [{ value: 'me', label: 'One person' }, { value: 'group', label: 'A group' }];
const HALVES = [{ value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }];
const WHY = CATEGORIES.map((v) => ({ value: v, label: v }));

const SIGNINGS: { value: Signing; label: string; hint: string }[] = [
  { value: 'kept', label: 'With my kept signature', hint: 'The one Company Details keeps for you.' },
  { value: 'draw', label: 'By drawing it here', hint: 'Sign with a finger, a pen or the mouse.' },
  { value: 'hand', label: 'By hand, on the printed copy', hint: 'Send it, then print it, sign it and hand it to HR. They approve once they have the paper.' },
];

/** The band an answer is read on, by the status it left the letter with. */
const ANSWERED: Record<Status, string> = {
  Approved: 'bg-good-soft text-good', Declined: 'bg-bad-soft text-bad', Returned: 'bg-warn-soft text-warn', 'For Review': 'bg-warn-soft text-warn', Withdrawn: 'bg-warn-soft text-warn', 'On file': 'bg-warn-soft text-warn',
};

interface KnownAccounts {
  /** None where nobody signs in, or until they are read. */
  known: Known[];
  /** Waits until they are read. */
  read: () => Promise<Known[]>;
}

/** The accounts, so a letter is shown to everyone on it. */
function useKnown(): KnownAccounts {
  const { ctx } = useKeystone();
  const accounts = useModuleApp().service(SERVICES.accounts);
  const [known, setKnown] = useState<Known[]>([]);
  const signedIn = ctx.who?.uid;

  const read = useMemo(() => {
    let asked: Promise<Known[]> | null = null;

    // Asked once; one that failed is asked again the next time.
    return () => {
      asked ??= (accounts && signedIn ? accounts.list() : Promise.resolve([])).catch((e: Error) => { asked = null; throw e; });

      return asked;
    };
  }, [accounts, signedIn]);

  useEffect(() => {
    let live = true;

    read().then((found) => { if (live) setKnown(found); }, () => {});

    return () => { live = false; };
  }, [read]);

  return { known, read };
}

function Excuses() {
  const { state, ctx, run } = useKeystone();
  const confirm = useConfirm();
  const { known, read } = useKnown();
  const answers = approves(ctx);
  const me = signerOf(ctx);
  const [draft, setDraft] = useDraft(DRAFT, () => newLetter(state, ctx));
  const [view, setView] = useDraft<View>(VIEW, () => (answers ? 'review' : 'register'));
  const [picked, setPicked] = useDraft(PICKED, () => '');
  const [month, setMonth] = useDraft(MONTH, () => monthOf(today(ctx)));
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState<Refusal | null>(null);
  const [sending, setSending] = useState(false);
  const paper = useRef<HTMLElement>(null);

  // A letter's reason is read by few, and so is a draft of it (docs/adr/0041).
  const drafts = useSavedDrafts(draft, setDraft, { module: ID, private: true, title: letterDraftTitle, blank: letterDraftBlank, restore: (d) => letterDraftFrom(state, ctx, d) });

  const letters = lettersOf(state);
  const editing = draft.editing ? letterOf(state, draft.editing) : undefined;
  const locked = editing ? letterLock(editing, ctx) : null;
  // Whoever it is from is an employee or an intern by their account, which decides who it is addressed to (docs/adr/0103).
  const d = useMemo(() => (locked && editing ? letterDraftOf(editing) : withKind(draft, ctx, known)), [locked, editing, draft, ctx, known]);
  const live = locked && editing ? editing : letterPreview(state, d, ctx);
  const settled = !locked && kindOf(draft, ctx, known);
  const goesTo = addressedTo(live, officeOf(state)).to.map((o) => o.name).join(' and ');
  const departments = departmentsOf(officeOf(state));
  const answer = editing?.decision ?? editing?.returned;
  // The names on the accounts, to pick from; none where nobody signs in.
  const suggestions = useMemo(() => (known.length ? known.map((k) => k.signatory || k.name) : undefined), [known]);
  // Whoever signs in writes their own letter; an approver also writes one for someone without an account.
  const ownName = !!ctx.who && !answers;
  const mayKeep = (!me || d.name === me) && hasKept(state, d.name);

  // A letter in its own words follows the days picked (docs/adr/0109).
  const set = (patch: Partial<LetterDraft>) => {
    const next = { ...draft, ...patch };
    const shows = (x: LetterDraft) => letterPreview(state, withKind(x, ctx, known), ctx);

    setDraft(next.body && patch.body === undefined ? { ...next, body: movedDays(next.body, shows(draft), shows(next)) } : next);
  };

  const open = (l: Letter) => { setDraft(letterDraftOf(l)); setError(null); setView('entry'); };

  // From the calendar: a letter this person may answer opens where they answer it.
  const openAbsence = (l: Letter) => {
    if (answerRefusal(l, ctx)) {
      open(l);

      return;
    }

    setPicked(l.no);
    setView('review');
  };

  const fresh = () => { setDraft(newLetter(state, ctx, known)); setError(null); setView('entry'); };
  const putOnFile = () => { setDraft(sentLetter(state, ctx, known)); setError(null); setView('entry'); };

  const send = useCallback(async () => {
    if (sending) return;
    let accounts = known;

    // A letter with someone else on it waits for the accounts: sent before they are read, it would not reach them.
    if (draft.group || answers) {
      setSending(true);

      try {
        accounts = await read();
      } catch {
        setError({ error: ACCOUNTS_UNREAD });

        return;
      } finally {
        setSending(false);
      }
    }

    const r = run((s, c) => sendLetter(s, draft, c, accounts));
    setError(r.ok ? null : r);

    if (!r.ok) return;
    drafts.finish(draft);
    // The form keeps the letter it sent: signed by hand, it is printed next.
    setDraft(letterDraftOf(r.record));
  }, [run, draft, known, read, answers, sending, drafts, setDraft]);

  const withdraw = (l: Letter) => confirm({
    title: `Withdraw ${l.no}?`, body: l.status === 'On file' ? 'It no longer counts as an absence. It stays in your list, and its days are free for another letter.' : 'HR no longer answers it. It stays in your list, and you can send another letter for the same day.', confirm: 'Withdraw',
    onConfirm: () => run((s, c) => withdrawLetter(s, l.no, c)),
  });

  const remove = (l: Letter) => confirm({
    title: `Delete ${l.no}?`, body: `The letter of ${whose(l)} is deleted for everyone on it. This cannot be undone.`, confirm: 'Delete', danger: true,
    onConfirm: () => { if (run((s, c) => deleteLetter(s, l.no, c)).ok && draft.editing === l.no) setDraft(newLetter(state, ctx)); },
  });

  const columns: Column<Letter>[] = [
    { key: 'no', header: 'EL No.', width: 124, cell: (l) => <><span className="block font-semibold text-gold-bright tabular-nums">{l.no}</span> <span className="block text-xs text-ink-2 tabular-nums">{shortDate(l.date)}</span></> },
    answers || !ctx.who
      ? { key: 'who', header: 'Who', cell: (l) => <><Tip text={names(l).join(', ')} says={isGroup(l) ? 'more' : 'cut'}><span className="block truncate">{whose(l)}</span></Tip> <span className="block truncate text-xs text-ink-2">{whatTheyAre(l)} · {l.department}</span></> }
      : { key: 'why', header: 'Reason', cell: (l) => <><span className="block truncate">{l.category}{isGroup(l) && <span className="text-ink-2"> · Group of {l.people.length}</span>}</span> <span className="block truncate text-xs text-ink-2">{l.decision?.note ? `HR: ${l.decision.note}` : reasonText(l)}</span></> },
    { key: 'when', header: 'Absent', width: 210, cell: (l) => <><span className="block tabular-nums">{whenText(l)}</span> <span className="block text-xs text-ink-2">{daysText(l)}</span></> },
    { key: 'status', header: 'Status', width: 128, stack: 'status', cell: (l) => <StatusPill status={l.status} tone={statusTone(l.status)} /> },
  ];

  const form = (
    <FormCard
      holds={editing && { label: editing.no, find: (s) => letterOf(s, editing.no) }}
      eyebrow="Notice of absence"
      title={editing ? `${locked ? 'Viewing' : 'Editing'} ${editing.no}` : d.sent ? 'Letter already sent' : 'New letter'}
      onSubmit={() => void send()}
      error={error}
      actions={<>
        {editing && prints(editing) && <PaperActions paper={paper} file={pdfName(editing)} />}
        {locked ? <Button onClick={fresh}>New letter</Button> : <>
          {editing && <Button onClick={() => withdraw(editing)}>Withdraw…</Button>}
          {!d.sent && <SaveDraftButton drafts={drafts} />}
          <Button kind="primary" type="submit">{d.sent ? 'Save letter' : sending ? 'Sending…' : editing ? 'Send again' : 'Send to HR'}</Button>
        </>}
      </>}
    >
      {editing?.status === 'For Review' && <p className="m-0 text-[13px] text-pretty text-ink">{editing.no} is with HR.{!locked && ' You can still change it, and it is sent again.'}</p>}
      {d.sent && !locked && <p className="m-0 text-[13px] text-pretty text-ink">{editing ? `${editing.no} is on file. It was sent outside Keystone.` : 'For a letter you sent outside Keystone, by email or on paper. It is only kept here: nobody is asked to answer it.'}</p>}
      {editing && answer && (editing.decision || editing.status === 'For Review') && (
        <p className={cn('m-0 rounded-control px-3 py-2 text-[13px] text-pretty', ANSWERED[editing.status])}>
          <b className="font-semibold">{answerLine(answer, editing.decision ? editing.status : 'Returned')}</b>{answer.note && ` ${answer.note}`}
        </p>
      )}
      {locked && <p className="m-0 text-[13px] text-pretty text-ink-2">{locked}</p>}
      <fieldset disabled={!!locked} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <FieldRow>
          <Fills part="name">
            <Field name="name" label="Name" hint={ownName ? 'The name on your account.' : ctx.who ? 'Yours, or whoever has no account.' : 'Nobody signs in on this computer, so type your name.'}>
              <TextInput
                capitalize readOnly={ownName} suggestions={suggestions} value={d.name}
                // A kept signature is only its own person's to sign with, so another name is signed by drawing.
                onChange={(name) => set({ name, department: departmentFor(state, name, known) ?? draft.department, ...(draft.signing === 'kept' && { signing: 'draw' }) })}
              />
            </Field>
          </Fills>
          {settled
            ? <Field label="Intern or employee" hint={`From ${ownName || d.name === me ? 'your' : 'their'} account.${d.sent ? '' : goesTo ? ` Addressed to ${goesTo}.` : ' HR still has to set who it is addressed to.'}`}><TextInput readOnly value={settled === 'employee' ? 'Employee' : 'Intern'} onChange={() => {}} /></Field>
            : <Field label="Intern or employee" hint="Picks the letter’s wording and who it is addressed to."><SelectInput value={d.kind} onChange={(kind) => set({ kind: kind === 'employee' ? 'employee' : 'intern' })} options={KINDS} /></Field>}
        </FieldRow>
        <FieldRow>
          {d.kind === 'employee' && <Fills part="position"><Field name="position" label="Position" optional={d.sent}><TextInput capitalize value={d.position} onChange={(position) => set({ position })} /></Field></Fills>}
          <Field name="department" label="Department" hint={departments.length > 0 && d.kind === 'intern' && !d.sent ? 'Decides who else signs the letter.' : undefined}>
            {departments.length
              // One typed before the departments were set stays as it is until another is picked.
              ? <SelectInput value={d.department} onChange={(department) => set({ department })} options={[...new Set([...departments, ...(d.department ? [d.department] : [])])].map((v) => ({ value: v, label: v }))} />
              : <TextInput capitalize value={d.department} onChange={(department) => set({ department })} />}
          </Field>
          <Field name="group" label="Who it is for" hint="A group is absent the same days for the same reason.">
            <SelectInput value={d.group ? 'group' : 'me'} onChange={(v) => set({ group: v === 'group', others: draft.others.length ? draft.others : [blankOther()] })} options={FOR} />
          </Field>
        </FieldRow>
        {d.group && <Others draft={d} suggestions={suggestions} onChange={(others) => set({ others })} />}
        <FormSection>Absence</FormSection>
        <Fills part="when">
          <FieldRow>
            <Field label="How long"><SelectInput value={d.span} onChange={(v) => set({ span: SPANS.find((s) => s.value === v)?.value ?? 'full' })} options={SPANS} /></Field>
            <Field name="from" label={d.span === 'multi' ? 'From' : 'Date'}><TextInput type="date" value={d.from} onChange={(from) => set({ from, ...(draft.to < from && { to: from }) })} /></Field>
            {d.span === 'multi' && <Field name="to" label="To" hint={`${daysText({ span: d.span, from: d.from, to: d.to })}, weekends left out.`}><TextInput type="date" value={d.to} onChange={(to) => set({ to })} /></Field>}
          </FieldRow>
          {d.span === 'half' && (
            <FieldRow>
              <Field label="Which half">
                <SelectInput value={d.half} onChange={(v) => { const half = v === 'afternoon' ? 'afternoon' : 'morning'; set({ half, hours: HALF_HOURS[half] }); }} options={HALVES} />
              </Field>
              <Field label="Hours" optional><TextInput value={d.hours} onChange={(hours) => set({ hours })} /></Field>
            </FieldRow>
          )}
        </Fills>
        {d.sent && <>
          <FormSection>The letter</FormSection>
          <Field name="sentOn" label="Sent on"><TextInput type="date" value={d.sentOn ?? ''} onChange={(sentOn) => set({ sentOn })} /></Field>
          <Field name="original" label="Original letter" hint="A PDF of at most 600 KB, or a photo of it. Only the people on it, HR and the CEO can open it.">
            <PickOriginal original={d.original} onPick={(original) => set({ original })} />
          </Field>
        </>}
        <FormSection>Reason</FormSection>
        <Field label="Kind of reason" hint={`${d.categoryPicked ? '' : 'Follows the reason until you pick one. '}For HR’s records; it does not print.`}><SelectInput value={live.category} onChange={(category) => set({ category, categoryPicked: true })} options={WHY} /></Field>
        <Fills part="reason">
          <Field name="reason" label="Reason" optional={d.sent} hint={d.sent ? 'Leave it blank when the original says it.' : d.body !== undefined ? 'Why, in your own words, for HR’s records. What prints is the letter below.' : `Finishes the letter’s first sentence, so start with “as ${d.group ? 'we' : 'I'}…”. ${d.reason.trim().length} of ${REASON_MOST} characters, at least ${REASON_LEAST}.`}>
            <TextArea rows={4} value={d.reason} onChange={(reason) => set({ reason })} />
          </Field>
        </Fills>
        {!d.sent && !locked && <LetterWords key={`${draft.editing} ${draft.savedDraft}`} letter={live} onBody={(body) => set({ body })} />}
        {!d.sent && <><FormSection>Signature</FormSection>
        <Fills part="signature">
          <Field name="signing" label="Signed" hint={SIGNINGS.find((s) => s.value === d.signing)?.hint}>
            <SelectInput value={d.signing} onChange={(v) => set({ signing: SIGNINGS.find((s) => s.value === v)?.value ?? 'draw' })} options={SIGNINGS.filter((s) => s.value !== 'kept' || mayKeep || d.signing === 'kept')} />
          </Field>
          {/* One box per letter: another letter's starts blank, or with what was drawn on it. */}
          {d.signing === 'draw' && !locked && <div className="max-w-md"><SignaturePad key={`${draft.editing} ${draft.savedDraft}`} start={draft.signature} onSign={(signature) => set({ signature })} /></div>}
        </Fills></>}
      </fieldset>
    </FormCard>
  );

  return (
    <>
      <ScreenHeader
        eyebrow="People" title="Excuse Letters" line={lettersLine(state, ctx)}
        actions={<>
          {setsOffice(ctx) && <Button onClick={() => setSettings(true)}>Letter settings…</Button>}
          <Button onClick={putOnFile}>Save a sent letter</Button>
          <Button kind={view === 'register' ? 'primary' : 'secondary'} onClick={fresh}>New letter</Button>
        </>}
      />
      <Tabs<View>
        label="Excuse letters"
        value={!answers && view === 'review' ? 'register' : view}
        onChange={setView}
        tabs={[
          ...(answers ? [{ value: 'review' as const, label: 'To review', note: waitingLetters(state).length, panel: <Review picked={picked} onPick={setPicked} /> }] : []),
          {
            value: 'register', label: answers || !ctx.who ? 'All letters' : 'My letters', note: letters.length,
            panel: (
              <>
                <SavedDrafts drafts={drafts} noun="letter" onOpen={() => { setError(null); setView('entry'); }} />
                <Panel>
                  <Register
                    label="Excuse letters" columns={columns} rows={letters} rowKey={(l) => l.no} rowLabel={(l) => `${l.no}, ${whose(l)}`} current={draft.editing} paged onOpen={open}
                    actions={(l) => [
                      { label: letterLock(l, ctx) ? 'View' : 'Edit', onSelect: () => open(l) },
                      { label: 'Withdraw…', danger: true, disabled: !!letterLock(l, ctx), onSelect: () => withdraw(l) },
                      ...(deletes(ctx) ? [{ label: 'Delete…', danger: true, onSelect: () => remove(l) }] : []),
                    ]}
                    empty={<EmptyState text="No letters yet." action={<Button size="sm" kind="primary" onClick={fresh}>Write a letter</Button>} />}
                  />
                </Panel>
              </>
            ),
          },
          { value: 'calendar', label: 'Calendar', panel: <Calendar month={month} onMonth={setMonth} onOpen={openAbsence} /> },
          {
            value: 'entry', label: 'Letter entry', note: editing ? editing.no : 'New',
            panel: (
              <Workspace
                form={form} previewTitle="Letter" previewNote={d.sent ? 'As it was sent' : locked ? 'As saved' : 'Updates as you type'}
                preview={d.sent || live.original ? <OriginalView no={live.no} original={live.original} /> : <LetterPaper ref={paper} letter={live} office={officeOf(state)} company={companyOf(state)} />}
              />
            ),
          },
        ]}
      />
      <Sheet open={settings} onOpenChange={setSettings} title="Letter settings" description="Who letters are addressed to, who notes them, and who signs for each department’s interns. Letters already approved keep theirs.">
        {settings && <OfficeForm onDone={() => setSettings(false)} />}
      </Sheet>
    </>
  );
}

export const excusesModule: ModuleDef = {
  id: ID,
  title: 'Excuse Letters',
  blurb: 'Tell HR about an absence, yours or a group’s. They approve, return or decline the letter, and it prints on the company’s letterhead.',
  // Right after the Directory: everyone opens both, and few open Timekeeping and Payroll.
  order: 5.5,
  section: 'people',
  icon: CalendarOff,
  onHome: true,
  stat: (s) => ['Waiting for HR', String(lettersWithHr(s))],
  finding: lettersFinding,
  waiting: lettersWaiting,
  openWaiting: (no, app) => {
    const l = letterOf(app.state, no);

    if (l?.status === 'Returned') app.setDraft(DRAFT, letterDraftOf(l));
    else app.setDraft(PICKED, no);
    app.setDraft<View>(VIEW, l?.status === 'Returned' ? 'entry' : 'review');
    app.go(ID);
  },
  create: { label: 'New excuse letter', run: (app) => { app.setDraft(DRAFT, newLetter(app.state, app.ctx)); app.setDraft<View>(VIEW, 'entry'); app.go(ID); } },
  logTags: { [TAG]: 'Excuse letters' },
  documents: letterDocuments,
  memberGrant: APPROVER,
  provides: { [SERVICES.departments]: { list: (s) => departmentsOf(officeOf(s)) } satisfies Departments },
  Screen: Excuses,
};
