import { Button, cn, EmptyState, Field, FieldMarks, Panel, SectionLabel, TextArea, useConfirm, type Refusal } from '@keystone/ui';
import { useId, useRef, useState, type RefObject } from 'react';
import { companyOf, shortDate } from '@keystone/core';
import { PaperActions, useKeystone, Workspace } from '@keystone/kit';
import { LetterPaper } from './LetterPaper';
import {
  alsoOut, answerLetter, answerRefusal, awaitsPaper, daysText, earlierLetters, isGroup, maySign, names, officeOf, paperReceived, pdfName, reasonText, signatoriesText, signingLine, signLetter, waitingLetters, whatTheyAre, whenText, whose,
  type Letter, type Verdict,
} from './rules';

/** One letter waiting for an answer: what it asks, what HR would look up first, and the answer. */
function Decide({ letter: l, paper }: { letter: Letter; paper: RefObject<HTMLElement | null> }) {
  const { state, ctx, run } = useKeystone();
  const confirm = useConfirm();
  const [note, setNote] = useState('');
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const refusal = answerRefusal(l, ctx);

  const answer = (verdict: Verdict) => {
    const r = run((s, c) => answerLetter(s, l.no, verdict, note, c));

    setError(r.ok ? null : r);
  };

  const signatories = signatoriesText(state, l);

  const facts: [label: string, value: string][] = [
    ...(isGroup(l) ? [['People', names(l).join(', ')] satisfies [string, string]] : []),
    ['Absent', `${whenText(l)}${l.hours ? ` (${l.hours})` : ''}, ${daysText(l).toLowerCase()}`],
    ['Department', l.department],
    ['Sent', shortDate(l.date)],
    ['Earlier letters', earlierLetters(state, l)],
    ['Also out', alsoOut(state, l)],
    ['Signed', l.signing === 'hand' ? `By hand; paper copy ${l.paperIn ? 'received' : 'not received yet'}` : 'In Keystone'],
    ...(signatories ? [['Noted by', signatories] satisfies [string, string]] : []),
    ...(l.returned?.note ? [['Returned before', l.returned.note] satisfies [string, string]] : []),
  ];

  return (
    <Panel as="section" aria-label={`${l.no}, ${whose(l)}`} className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <SectionLabel>{whose(l)}</SectionLabel>
        <span className="text-[13px] font-semibold text-gold-bright tabular-nums">{l.no}</span>
      </div>
      <p className="m-0 text-sm text-pretty [overflow-wrap:anywhere] text-ink">{reasonText(l)}</p>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-y border-line py-3 text-[13px]">
        {facts.map(([label, value]) => <div key={label} className="contents"><dt className="text-ink-2">{label}</dt><dd className="m-0 [overflow-wrap:anywhere] tabular-nums">{value}</dd></div>)}
      </dl>
      <PaperActions paper={paper} file={pdfName(l)} />
      {refusal ? <p className="m-0 text-[13px] text-pretty text-ink-2">{refusal}</p> : (
        <>
          <FieldMarks refusal={error} describedBy={said}>
            <Field name="note" label="Note" hint="Needed to return or decline. Shown with your answer to everyone on the letter.">
              <TextArea rows={2} value={note} onChange={setNote} />
            </Field>
          </FieldMarks>
          {error && <p id={said} role="alert" className="m-0 text-[13px] text-pretty text-bad">{error.error}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              kind="danger"
              className="mr-auto"
              disabled={!note.trim()}
              onClick={() => confirm({ title: `Decline ${l.no}?`, body: `${whose(l)} will see your answer and your note. A declined letter cannot be reopened.`, confirm: 'Decline', danger: true, onConfirm: () => answer('Declined') })}
            >
              Decline…
            </Button>
            <Button disabled={!note.trim()} onClick={() => answer('Returned')}>Return for changes</Button>
            {maySign(state, l, ctx) && <Button onClick={() => run((s, c) => signLetter(s, l.no, c))}>Sign</Button>}
            {awaitsPaper(l)
              ? <Button kind="primary" onClick={() => run((s, c) => paperReceived(s, l.no, c))}>Paper copy received</Button>
              : <Button kind="primary" onClick={() => confirm({ title: `Approve ${l.no}?`, body: `${names(l).join(', ')}: excused ${whenText(l)}. ${signingLine(state, l, ctx)}`, confirm: 'Approve', onConfirm: () => answer('Approved') })}>Approve…</Button>}
          </div>
        </>
      )}
    </Panel>
  );
}

/** The letters waiting for HR beside the one picked, as sent. */
export function Review({ picked, onPick }: { picked: string; onPick: (no: string) => void }) {
  const { state } = useKeystone();
  const paper = useRef<HTMLElement>(null);
  const waiting = waitingLetters(state);
  const current = waiting.find((l) => l.no === picked) ?? waiting[0];

  if (!current) return <Panel><EmptyState text="No letters wait for an answer." /></Panel>;

  return (
    <Workspace
      previewTitle="Letter"
      previewNote="As sent"
      preview={<LetterPaper ref={paper} letter={current} office={officeOf(state)} company={companyOf(state)} />}
      form={
        <div className="flex min-w-0 flex-col gap-4">
          <Panel className="p-1">
            <ul aria-label="Letters to review" className="m-0 flex list-none flex-col gap-0.5 p-0">
              {waiting.map((l) => (
                <li key={l.no}>
                  <button
                    type="button"
                    aria-current={l.no === current.no || undefined}
                    onClick={() => onPick(l.no)}
                    className={cn('flex w-full items-center gap-3 rounded-control px-3 py-2 text-left text-[13px] transition-colors duration-150 ease-out hover:bg-ink/6', l.no === current.no && 'bg-gold-tint hover:bg-gold-tint')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{whose(l)}</span>
                      <span className="block truncate text-xs text-ink-2">{whatTheyAre(l)} · {l.category}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-ink tabular-nums">{whenText(l)}</span>
                      <span className="block text-xs text-ink-2">{daysText(l)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          {/* A note belongs to its letter: another letter starts without it. */}
          <Decide key={current.no} letter={current} paper={paper} />
        </div>
      }
    />
  );
}
