import {
  Button, cn, Field, FieldMarks, FieldRow, Panel, SectionLabel, SelectInput, StatusPill, Tabs, TextInput, useConfirm, type Refusal, type Tone,
} from '@keystone/ui';
import { useId, useState } from 'react';
import { DASH, isISODate, longDate, sentenceOf, shortDate, today, type Change, type Ctx, type TerminalState } from '@keystone/core';
import { useDraft, useKeystone, type StoredFiles } from '@keystone/kit';
import {
  COPY_STATUS_LABEL, hoursMinutes, REVIEW_STATUS_LABEL, reviewsText, shownEndText, workDaysOf, workDaysText, type CopyStatus, type ReviewStatus,
} from './onboard';
import {
  batchLabel, checkReview, CLEARANCES, copiesOf, dateText, DOCUMENTS, dropDocument, dropScan, fileFor, filePaper, FILE_TYPES, GENDERS, ID, internsOf, isActive,
  keepDocument, keepScan, kindOf, NOT_NEEDED, openReviewsEarly, placesOf, progressFor, reminderFor, REQUIREMENTS, reviewsFor, sendReview, setClearance, STATUS_TONE, updateHours,
  waiveReview, type Intern, type KeptFile, type RequirementKey,
} from './rules';

// One intern's record, as APG Onboard showed it (docs/adr/0064): each requirement's scanned and physical copy, the
// OJT hours and their pace, the Google reviews before the certificate, the documents, and the details.

type RecordTab = 'requirements' | 'ojt' | 'documents' | 'details';

const COPY_TONE: Record<CopyStatus, Tone> = { complete: 'good', 'not-needed': 'neutral', 'needs-paper': 'warn', 'needs-scan': 'warn', missing: 'bad' };

const REVIEW_TONE: Record<ReviewStatus, Tone> = { none: 'neutral', sent: 'warn', verified: 'good', 'not-found': 'bad', waived: 'neutral' };

/** A path of its own for each file kept, so a replacement never overwrites the file the record still names. */
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

/** "1.2 MB", "84 KB". */
const sizeText = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);


/**
 * Picking a file and keeping it, and opening or removing one kept. A file goes to storage first, then onto the record;
 * if the record refuses it, the file is taken back out, and a file the record no longer names is removed after.
 */
function useKeptFiles() {
  const { files, stored, kind, run, notify } = useKeystone();
  const [busy, setBusy] = useState<string | null>(null);

  /** Asks for a file, keeps it, and puts it on the record with `keep` in place of `before`, which is then removed. */
  async function add(what: string, key: Parameters<typeof fileFor>[1], no: string, ctx: Ctx, before: KeptFile | undefined, keep: (file: KeptFile) => (s: TerminalState, c: Ctx) => Change<Intern>) {
    if (!stored) return;
    const kindFor = kindOf(key);
    const picked = await files.open([{ name: kindFor === 'document' ? 'PDF, Word or picture' : 'PDF or picture', extensions: FILE_TYPES[kindFor].map((t) => t.extension) }]);

    if (!picked) return;
    let file: KeptFile;

    try {
      file = fileFor(no, key, { name: picked.name, size: picked.bytes.length }, nonce(), ctx);
    } catch (e) {
      notify(sentenceOf(e), 'error');

      return;
    }

    setBusy(what);

    try {
      await stored.put(file.path, picked.bytes, file.type);
      const r = run(keep(file));

      if (!r.ok) await stored.remove(file.path).catch(() => undefined);
      else if (before && before.path !== file.path) await stored.remove(before.path).catch(() => undefined);
    } catch (e) {
      notify(sentenceOf(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  /** Opens a kept file: in a new tab in a browser, or saved where the person says on the desktop. */
  async function open(file: KeptFile) {
    if (!stored) return;
    // Opened at once, while the tap still counts, so a phone's browser does not block it; filled when the file arrives.
    const tab = kind === 'browser' ? window.open('', '_blank') : null;

    try {
      const bytes = await stored.read(file.path);

      if (tab) {
        tab.location.href = URL.createObjectURL(new Blob([bytes.slice()], { type: file.type }));

        return;
      }

      await files.save(file.name, bytes, [{ name: file.name, extensions: [file.name.split('.').pop() ?? 'pdf'] }]);
    } catch (e) {
      tab?.close();
      notify(sentenceOf(e), 'error');
    }
  }

  /** Takes `file` off the record with `drop`, then removes it from storage. */
  async function remove(what: string, file: KeptFile, drop: (s: TerminalState, c: Ctx) => Change<Intern>) {
    if (!stored) return;
    const r = run(drop);

    if (!r.ok) return;
    setBusy(what);

    try {
      await stored.remove(file.path);
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }

    setBusy(null);
  }

  return { stored, busy, add, open, remove };
}

/** A kept file's line: its name, size, who kept it when, and Open. */
function FileLine({ file, onOpen }: { file: KeptFile; onOpen: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button type="button" onClick={onOpen} className="min-w-0 truncate text-left text-[13px] font-semibold text-gold-bright underline-offset-2 hover:underline" aria-label={`Open ${file.name}`}>
        {file.name}
      </button>
      <span className="shrink-0 text-xs text-ink-2 tabular-nums">{sizeText(file.size)} · {shortDate(file.at.slice(0, 10))}{file.by ? ` · ${file.by}` : ''}</span>
    </div>
  );
}

/** Why files cannot be kept here, when they cannot. */
function NoStorage({ stored }: { stored: StoredFiles | undefined }) {
  if (stored) return null;

  return <p className="m-0 text-xs text-ink-2">Scanned copies are kept in the cloud’s file storage, which this Keystone does not have.</p>;
}

/** One requirement: its status, the scanned copy kept, and the day the physical copy came in. */
function RequirementCard({ intern, k }: { intern: Intern; k: RequirementKey }) {
  const { ctx, run } = useKeystone();
  const kept = useKeptFiles();
  const req = REQUIREMENTS.find((r) => r.key === k)!;
  const status = copiesOf(intern, k);
  const scan = intern.scans[k];
  const paper = intern[k];
  const filed = isISODate(paper);
  const copy = k === 'cv' ? 'Soft copy' : 'Scanned copy';

  return (
    <Panel aria-labelledby={`req-${k}`} className={cn('flex flex-col gap-3 border-l-4', status === 'complete' ? 'border-l-good' : status === 'missing' ? 'border-l-bad' : status === 'not-needed' ? 'border-l-line' : 'border-l-warn')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`req-${k}`} className="m-0 text-[14px] font-semibold">{req.label}</h3>
        <StatusPill status={COPY_STATUS_LABEL[status]} tone={COPY_TONE[status]} />
      </div>
      {k === 'police' && paper !== NOT_NEEDED && (
        <div className="max-w-56">
          <SelectInput
            label="Which clearance"
            value={intern.clearance}
            onChange={(v) => run((s, c) => setClearance(s, intern.no, v, c))}
            options={[{ value: '', label: 'Not said' }, ...CLEARANCES.map((c) => ({ value: c.value, label: c.label }))]}
          />
        </div>
      )}
      {paper !== NOT_NEEDED && (
        <>
          <div className="flex flex-col gap-1.5">
            <SectionLabel>{copy}</SectionLabel>
            {scan ? <FileLine file={scan} onOpen={() => void kept.open(scan)} /> : <span className="text-[13px] text-ink-2">Not kept yet.</span>}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={!kept.stored || kept.busy !== null} onClick={() => void kept.add(k, k, intern.no, ctx, scan, (file) => (s, c) => keepScan(s, intern.no, k, file, c))}>
                {kept.busy === k ? 'Keeping…' : scan ? `Replace ${copy.toLowerCase()}` : `Add ${copy.toLowerCase()}`}
              </Button>
              {scan && <Button size="sm" kind="quiet" disabled={kept.busy !== null} onClick={() => void kept.remove(k, scan, (s, c) => dropScan(s, intern.no, k, c))}>Remove</Button>}
            </div>
            <NoStorage stored={kept.stored} />
          </div>
          <div className="flex flex-col gap-1.5">
            <SectionLabel>Physical copy</SectionLabel>
            <span className="text-[13px] text-ink-2">{filed ? `In the HR cabinet since ${shortDate(paper)}.` : paper.trim() ? `The spreadsheet says “${paper}”.` : 'Not in yet.'}</span>
            <div className="flex flex-wrap gap-2">
              {!filed && <Button size="sm" onClick={() => run((s, c) => filePaper(s, intern.no, k, today(c), c))}>Physical copy in today</Button>}
              {filed && <Button size="sm" kind="quiet" onClick={() => run((s, c) => filePaper(s, intern.no, k, '', c))}>Mark not in</Button>}
            </div>
          </div>
        </>
      )}
      <div className="border-t border-line pt-2">
        {paper === NOT_NEEDED
          ? <Button size="sm" kind="quiet" onClick={() => run((s, c) => filePaper(s, intern.no, k, '', c))}>Needed after all</Button>
          : <Button size="sm" kind="quiet" onClick={() => run((s, c) => filePaper(s, intern.no, k, NOT_NEEDED, c))}>Not needed for {intern.name.split(' ')[0]}</Button>}
      </div>
    </Panel>
  );
}

/** Hours rendered, as of a day: the form under the progress. */
function HoursForm({ intern, onDone }: { intern: Intern; onDone: () => void }) {
  const { ctx, run } = useKeystone();
  const [hours, setHours] = useState(intern.rendered ? String(Math.floor(intern.rendered)) : '');
  const [minutes, setMinutes] = useState(intern.rendered ? String(Math.round((intern.rendered % 1) * 60)) : '');
  const [asOf, setAsOf] = useState(today(ctx));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    const r = run((s, c) => updateHours(s, intern.no, hours, minutes, asOf, c));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form aria-label="Update hours" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow min={120}>
          <Field name="rendered" label="Hours rendered"><TextInput figures autoFocus value={hours} onChange={setHours} /></Field>
          <Field name="minutes" label="Minutes"><TextInput figures value={minutes} onChange={setMinutes} /></Field>
          <Field name="asOf" label="Counted up to" hint="The last day these hours include."><TextInput type="date" value={asOf} onChange={setAsOf} /></Field>
        </FieldRow>
      </FieldMarks>
      <div className="flex items-center justify-end gap-2">
        {error && <p id={said} role="alert" className="m-0 mr-auto text-xs text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save hours</Button>
      </div>
    </form>
  );
}

/** The hours: done of required, what is left, the pace and the end date, and Update hours. */
function HoursPanel({ intern }: { intern: Intern }) {
  const { ctx } = useKeystone();
  const [editing, setEditing] = useState(false);
  const p = progressFor(intern, ctx);
  const end = shownEndText(p);

  return (
    <Panel aria-labelledby="ojt-hours" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <SectionLabel id="ojt-hours">OJT hours</SectionLabel>
        {!editing && <Button size="sm" onClick={() => setEditing(true)}>Update hours</Button>}
      </div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <p className="m-0 font-display text-[28px] font-bold tabular-nums">{p.percent === null ? DASH : `${p.percent}%`}</p>
        <dl className="m-0 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-[13px]">
          <dt className="text-ink-2">Rendered</dt><dd className="m-0 tabular-nums">{hoursMinutes(p.rendered)}{p.asOf ? ` as of ${shortDate(p.asOf)}` : ''}</dd>
          <dt className="text-ink-2">Required</dt><dd className="m-0 tabular-nums">{p.required ? hoursMinutes(p.required) : 'Not set'}</dd>
          <dt className="text-ink-2">Remaining</dt><dd className="m-0 tabular-nums">{p.required ? hoursMinutes(p.remaining) : DASH}</dd>
        </dl>
      </div>
      {p.required > 0 && (
        <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Hours done" aria-valuenow={p.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
          <div className={cn('h-full rounded-full', p.done ? 'bg-good' : p.behind ? 'bg-warn' : 'bg-gold')} style={{ width: `${p.percent ?? 0}%` }} />
        </div>
      )}
      <p className={cn('m-0 text-[13px]', p.behind ? 'text-warn' : 'text-ink-2')}>
        {p.done ? 'The hours are done.'
          : !p.required ? 'Set the hours their school requires to see their pace.'
            : p.behind ? `Behind schedule: ${p.perDayNeeded ? `${hoursMinutes(p.perDayNeeded)} a work day` : 'more than the days left allow'} to finish by ${end}.`
              : `On track${end ? `, to finish ${p.endIsEstimate ? 'about' : 'by'} ${end}` : ''}${p.pace ? ` at ${hoursMinutes(p.pace)} a work day` : ''}.`}
        {' '}Works {workDaysText(workDaysOf(intern.schedule)) || 'Mon–Fri'}.
      </p>
      {editing && <HoursForm intern={intern} onDone={() => setEditing(false)} />}
    </Panel>
  );
}

/** What HR does with one place's review: record what the intern sent, check it, or waive it. */
function ReviewRow({ intern, placeId, name, url }: { intern: Intern; placeId: string; name: string; url: string }) {
  const { ctx, run } = useKeystone();
  const kept = useKeptFiles();
  const r = intern.reviews[placeId];
  const status: ReviewStatus = r?.status ?? 'none';
  const [mode, setMode] = useState<'none' | 'send' | 'not-found' | 'waive'>('none');
  const [text, setText] = useState('');
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const act = (rule: (s: TerminalState, c: Ctx) => ReturnType<typeof checkReview>) => {
    const out = run(rule);

    if (out.ok) { setMode('none'); setText(''); setError(null); } else setError(out);
  };

  return (
    <li className="flex flex-col gap-2 border-t border-line py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold">{name}{url && <a href={url} target="_blank" rel="noreferrer" className="ml-2 text-xs font-normal text-gold-bright">Open place</a>}</span>
        <StatusPill status={REVIEW_STATUS_LABEL[status]} tone={REVIEW_TONE[status]} />
      </div>
      {r?.link && <a href={r.link} target="_blank" rel="noreferrer" className="truncate text-xs text-gold-bright" aria-label={`Open ${intern.name}’s review of ${name}`}>{r.link}</a>}
      {r?.shot && <FileLine file={r.shot} onOpen={() => void kept.open(r.shot!)} />}
      {r?.note && <p className="m-0 text-xs text-ink-2">{status === 'waived' ? 'Waived: ' : 'Told the intern: '}{r.note}</p>}
      {mode === 'none' && (
        <div className="flex flex-wrap gap-2">
          {status !== 'verified' && status !== 'waived' && <Button size="sm" onClick={() => setMode('send')}>{r ? 'Record a new link' : 'Record the link they sent'}</Button>}
          {status === 'sent' && <Button size="sm" onClick={() => act((s, c) => checkReview(s, intern.no, placeId, true, '', c))}>Verified</Button>}
          {status === 'sent' && <Button size="sm" kind="quiet" onClick={() => setMode('not-found')}>Not found…</Button>}
          {status !== 'verified' && status !== 'waived' && <Button size="sm" kind="quiet" onClick={() => setMode('waive')}>Waive…</Button>}
          {r?.link && !r.shot && <Button size="sm" kind="quiet" disabled={!kept.stored || kept.busy !== null} onClick={() => void kept.add(placeId, `review-${placeId}`, intern.no, ctx, undefined, (file) => (s, c) => sendReview(s, intern.no, placeId, r.link, file, c))}>Add screenshot</Button>}
        </div>
      )}
      {mode !== 'none' && (
        <form
          aria-label={mode === 'send' ? `Review of ${name}` : mode === 'waive' ? `Waive the review of ${name}` : `Review of ${name} not found`}
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();

            if (mode === 'send') act((s, c) => sendReview(s, intern.no, placeId, text, undefined, c));
            else if (mode === 'waive') act((s, c) => waiveReview(s, intern.no, placeId, text, c));
            else act((s, c) => checkReview(s, intern.no, placeId, false, text, c));
          }}
        >
          <FieldMarks refusal={error} describedBy={said}>
            <div className="min-w-0 flex-1">
              <Field name={mode === 'send' ? 'link' : mode === 'waive' ? 'reason' : 'note'} label={mode === 'send' ? 'The review’s Google Maps link' : mode === 'waive' ? 'Why it is waived' : 'What was wrong, for the intern'}>
                <TextInput autoFocus value={text} onChange={setText} />
              </Field>
            </div>
          </FieldMarks>
          <Button onClick={() => { setMode('none'); setError(null); }}>Cancel</Button>
          <Button kind="primary" type="submit">{mode === 'send' ? 'Record' : mode === 'waive' ? 'Waive' : 'Not found'}</Button>
          {error && <p id={said} role="alert" className="m-0 w-full text-xs text-bad">{error.error}</p>}
        </form>
      )}
    </li>
  );
}

/** The Google reviews asked before the certificate, place by place. */
function ReviewsPanel({ intern }: { intern: Intern }) {
  const { state, ctx, run } = useKeystone();
  const places = placesOf(state);
  const summary = reviewsFor(state, intern, ctx);
  const sent = Object.keys(intern.reviews);

  if (!places.length && !sent.length) {
    return (
      <Panel aria-labelledby="ojt-reviews">
        <SectionLabel id="ojt-reviews">Google reviews</SectionLabel>
        <p className="m-0 mt-2 text-[13px] text-ink-2">No places to review yet. Add them on the Google reviews tab, and each intern on OJT reviews them before their certificate.</p>
      </Panel>
    );
  }

  return (
    <Panel aria-labelledby="ojt-reviews" className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <SectionLabel id="ojt-reviews">Google reviews</SectionLabel>
        <span className="text-xs text-ink-2">
          {!summary.asked ? 'Not asked of this intern.' : summary.cleared ? 'All verified: the certificate can be issued.' : `${reviewsText(summary)}; ${summary.open ? 'open to the intern' : 'opens at 90% of the hours'}.`}
        </span>
      </div>
      {summary.asked && !summary.open && <div><Button size="sm" kind="quiet" onClick={() => run((s, c) => openReviewsEarly(s, intern.no, c))}>Open it now</Button></div>}
      <ul aria-label="Google reviews" className="m-0 list-none p-0">
        {places.map((p) => <ReviewRow key={p.id} intern={intern} placeId={p.id} name={p.name} url={p.url} />)}
      </ul>
    </Panel>
  );
}

/** The work plan and the signed certificate. */
function Documents({ intern }: { intern: Intern }) {
  const { state, ctx } = useKeystone();
  const kept = useKeptFiles();
  const summary = reviewsFor(state, intern, ctx);

  return (
    <div className="grid items-start gap-3 min-[800px]:grid-cols-2">
      {DOCUMENTS.map((d) => {
        const file = intern.docs[d.key];
        const held = d.key === 'coc' && !file && isActive(intern) && !summary.cleared;

        return (
          <Panel key={d.key} aria-labelledby={`doc-${d.key}`} className="flex flex-col gap-2">
            <h3 id={`doc-${d.key}`} className="m-0 text-[14px] font-semibold">{d.label}</h3>
            {file ? <FileLine file={file} onOpen={() => void kept.open(file)} /> : <span className="text-[13px] text-ink-2">{d.key === 'coc' && intern.proof ? `Issued (${intern.proof}); no signed copy kept.` : 'Not kept yet.'}</span>}
            {held && <p className="m-0 text-xs text-warn">Waits for the Google reviews ({reviewsText(summary)}).</p>}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={!kept.stored || kept.busy !== null || held} onClick={() => void kept.add(d.key, d.key, intern.no, ctx, file, (f) => (s, c) => keepDocument(s, intern.no, d.key, f, c))}>
                {kept.busy === d.key ? 'Keeping…' : file ? 'Replace' : d.key === 'coc' ? 'Add the signed copy' : 'Add'}
              </Button>
              {file && <Button size="sm" kind="quiet" disabled={kept.busy !== null} onClick={() => void kept.remove(d.key, file, (s, c) => dropDocument(s, intern.no, d.key, c))}>Remove</Button>}
            </div>
            <NoStorage stored={kept.stored} />
          </Panel>
        );
      })}
    </div>
  );
}

/** Everything else on the record, read-only: edited with Edit details. */
function Details({ intern }: { intern: Intern }) {
  const rows: [string, string][] = [
    ['School', intern.school], ['Course', intern.course], ['Role', intern.role], ['Gender', GENDERS.find((g) => g.value === intern.gender)?.label ?? ''],
    ['Email', intern.email], ['Mobile number', intern.phone], ['Home address', intern.address],
    ['Emergency contact', [intern.emergencyName, intern.emergencyPhone].filter(Boolean).join(' · ')], ['ID number', intern.idNo], ['Batch', batchLabel(intern.batch)],
    ['Dates', [intern.start && dateText(intern.start), intern.end && dateText(intern.end)].filter(Boolean).join(' – ')], ['Schedule', intern.schedule],
    ['Proof of completion', intern.proof], ['Remarks', intern.remarks],
  ];

  return (
    <Panel>
      <dl className="m-0 grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-2">{k}</dt>
            <dd className="m-0 [overflow-wrap:anywhere]">{v || DASH}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/** One intern's record: what HR does for them day to day. */
export function InternRecord({ no, onBack, onEdit }: { no: string; onBack: () => void; onEdit: (i: Intern) => void }) {
  const { state, ctx, notify } = useKeystone();
  const confirm = useConfirm();
  const [tab, setTab] = useDraft<RecordTab>(`${ID}.record-tab`, () => 'requirements');
  const intern = internsOf(state).find((i) => i.no === no);

  if (!intern) {
    return (
      <Panel>
        <p className="m-0 text-[13px]">{no} is no longer on the register.</p>
        <Button className="mt-3" onClick={onBack}>Back to interns</Button>
      </Panel>
    );
  }

  const p = progressFor(intern, ctx);
  const left = REQUIREMENTS.filter((r) => !['complete', 'not-needed'].includes(copiesOf(intern, r.key))).length;

  const copyReminder = async () => {
    const text = reminderFor(state, intern, ctx);

    try {
      await navigator.clipboard.writeText(text);
      notify(`The reminder to ${intern.name} is copied. Paste it in a message to them.`);
    } catch {
      confirm({ title: `Reminder to ${intern.name}`, body: text, confirm: 'Done', onConfirm: () => undefined });
    }
  };

  return (
    <section aria-label={`${intern.name}’s record`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button kind="quiet" onClick={onBack} aria-label="Back to interns">‹ Interns</Button>
        {/* On a phone the name takes a row of its own, under the way back and the status. */}
        <div className="min-w-0 flex-1 max-sm:order-1 max-sm:basis-full">
          <h2 className="m-0 font-display text-[18px] font-bold [overflow-wrap:anywhere] sm:truncate">{intern.name}</h2>
          <p className="m-0 text-xs text-ink-2">{[batchLabel(intern.batch), intern.idNo, intern.school].filter(Boolean).join(' · ')}</p>
        </div>
        <StatusPill status={intern.status === 'Incomplete requirements' ? 'Incomplete' : intern.status} tone={STATUS_TONE[intern.status]} />
        <div className="flex flex-wrap gap-2 max-sm:order-2">
          {isActive(intern) && <Button size="sm" onClick={() => void copyReminder()}>Copy reminder</Button>}
          <Button size="sm" kind="primary" onClick={() => onEdit(intern)}>Edit details</Button>
        </div>
      </div>
      <Tabs<RecordTab>
        label={`${intern.name}’s record`}
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: 'requirements', label: 'Requirements', note: left ? `${left} left` : 'done',
            panel: <div className="grid items-start gap-3 min-[800px]:grid-cols-2">{REQUIREMENTS.map((r) => <RequirementCard key={r.key} intern={intern} k={r.key} />)}</div>,
          },
          {
            value: 'ojt', label: 'OJT', note: p.percent === null ? undefined : `${p.percent}%`,
            panel: <div className="grid items-start gap-3 min-[900px]:grid-cols-2"><HoursPanel intern={intern} /><ReviewsPanel intern={intern} /></div>,
          },
          { value: 'documents', label: 'Documents', panel: <Documents intern={intern} /> },
          { value: 'details', label: 'Details', panel: <Details intern={intern} /> },
        ]}
      />
      <p className="m-0 text-xs text-ink-2">Kept as {intern.no}{isISODate(intern.start) ? ` · on OJT from ${longDate(intern.start)}` : ''}.</p>
    </section>
  );
}
