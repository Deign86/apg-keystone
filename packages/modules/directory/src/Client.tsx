import { Button, Field, FieldMarks, FieldRow, StatusPill, TextArea, TextInput, useConfirm, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { count, DOCUMENT_FILES, keptFile, peso, recordsOf, SERVICES, shortDate, type ClientContract, type DirectoryRecord } from '@keystone/core';
import { FileLine, NoStorage, useKeptFiles, useKeystone, useModuleApp } from '@keystone/kit';
import {
  addPaper, canRenew, clientStanding, CONTRACT_NAMES, contractDraftOf, contractsOf, contractStanding, datesOf, ID, lastDay, newContract, PAPER_NAMES, papersOf, paperStanding,
  removeContract, removePaper, renewalOf, saveContract, type ContractDraft,
} from './rules';

// One client's record (docs/adr/0100): who they are, their contracts, their other documents, and what they were billed.

const LINK = 'text-gold-bright underline underline-offset-2 hover:text-ink';

/** How many of a client's statements are listed. Billing Statements has the rest. */
const LATEST = 5;

type Kept = ReturnType<typeof useKeptFiles>;

type Picked = NonNullable<Awaited<ReturnType<Kept['pick']>>>;

/** One part of a client's record, under its heading. */
function Part({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="m-0 text-sm font-semibold text-ink">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The file a form will keep: picking one, and which was picked. */
function PickFile({ kept, label, picked, onPick }: { kept: Kept; label: string; picked: Picked | null; onPick: (file: Picked) => void }) {
  if (!kept.stored) return <NoStorage stored={kept.stored} />;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={kept.busy !== null} onClick={() => void kept.pick(DOCUMENT_FILES).then((file) => { if (file) onPick(file); })}>{label}</Button>
      <span className="min-w-0 text-[13px] [overflow-wrap:anywhere] text-ink-2">{picked?.name ?? 'PDF, Word, JPG or PNG, up to 15 MB.'}</span>
    </div>
  );
}

function ContractForm({ client: d, start, kept, onDone }: { client: DirectoryRecord; start: ContractDraft; kept: Kept; onDone: () => void }) {
  const { state, run } = useKeystone();
  const [draft, setDraft] = useState(start);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const before = contractsOf(d).find((c) => c.id === start.editing)?.file;
  const names = [...new Set([...CONTRACT_NAMES, ...recordsOf(state, 'Client').flatMap(contractsOf).map((c) => c.what)])];

  const save = async (e: FormEvent) => {
    e.preventDefault();

    const r = picked
      ? await kept.keep('contract', picked, (p, nonce, ctx) => keptFile(`${ID}/${d.code}/contract-${nonce}`, p, DOCUMENT_FILES, ctx), (file) => (s, c) => saveContract(s, d.code, draft, file, c), before)
      : run((s, c) => saveContract(s, d.code, draft, undefined, c));

    if (r?.ok) onDone(); else setError(r);
  };

  return (
    <form noValidate aria-label={start.editing ? 'Edit contract' : 'New contract'} className="flex flex-col gap-4" onSubmit={(e) => void save(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field name="what" label="What it is for"><TextInput capitalize suggestions={names} value={draft.what} onChange={(what) => setDraft({ ...draft, what })} /></Field>
        <FieldRow>
          <Field name="from" label="Starts"><TextInput type="date" value={draft.from} onChange={(from) => setDraft({ ...draft, from })} /></Field>
          <Field name="until" label="Ends" optional><TextInput type="date" value={draft.until} onChange={(until) => setDraft({ ...draft, until })} /></Field>
        </FieldRow>
        <Field label="Notes" optional><TextArea rows={2} value={draft.note} onChange={(note) => setDraft({ ...draft, note })} /></Field>
      </FieldMarks>
      <PickFile kept={kept} label={before ? 'Replace signed copy…' : 'Choose signed copy…'} picked={picked} onPick={setPicked} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {error && <p id={said} role="alert" className="m-0 mr-auto text-[13px] text-pretty text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={kept.busy !== null}>{kept.busy === 'contract' ? 'Keeping…' : 'Save contract'}</Button>
      </div>
    </form>
  );
}

function PaperForm({ client: d, kept, onDone }: { client: DirectoryRecord; kept: Kept; onDone: () => void }) {
  const [draft, setDraft] = useState({ what: '', until: '' });
  const [picked, setPicked] = useState<Picked | null>(null);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = async (e: FormEvent) => {
    e.preventDefault();

    if (!draft.what.trim()) return setError({ error: 'Enter what the document is.', fields: ['what'] });

    if (!picked) return setError({ error: 'Choose the file to keep.' });
    const r = await kept.keep('paper', picked, (p, nonce, ctx) => keptFile(`${ID}/${d.code}/document-${nonce}`, p, DOCUMENT_FILES, ctx), (file) => (s, c) => addPaper(s, d.code, draft, file, c));

    if (r?.ok) onDone(); else setError(r);
  };

  return (
    <form noValidate aria-label="New document" className="flex flex-col gap-4" onSubmit={(e) => void save(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow>
          <Field name="what" label="What it is"><TextInput capitalize suggestions={PAPER_NAMES} value={draft.what} onChange={(what) => setDraft({ ...draft, what })} /></Field>
          <Field label="Valid until" optional><TextInput type="date" value={draft.until} onChange={(until) => setDraft({ ...draft, until })} /></Field>
        </FieldRow>
      </FieldMarks>
      <PickFile kept={kept} label="Choose file…" picked={picked} onPick={(file) => { setPicked(file); setError(null); }} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {error && <p id={said} role="alert" className="m-0 mr-auto text-[13px] text-pretty text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={kept.busy !== null}>{kept.busy === 'paper' ? 'Keeping…' : 'Save document'}</Button>
      </div>
    </form>
  );
}

const ROW = 'flex flex-col gap-2 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0';

function Contracts({ client: d, until }: { client: DirectoryRecord; until?: string }) {
  const { ctx } = useKeystone();
  const confirm = useConfirm();
  const kept = useKeptFiles();
  const [form, setForm] = useState<ContractDraft | null>(null);
  const contracts = [...contractsOf(d)].sort((a, b) => b.from.localeCompare(a.from));

  const remove = (c: ClientContract) => confirm({
    title: `Remove the ${c.what} contract?`, body: `${datesOf(c)}. ${c.file ? 'Its signed copy is deleted with it.' : 'It has no signed copy.'}`, confirm: 'Remove contract', danger: true,
    onConfirm: () => void kept.remove('contract', c.file ? [c.file] : [], (s, x) => removeContract(s, d.code, c.id, x)),
  });

  return (
    <Part title="Contracts" action={!form && <Button size="sm" onClick={() => setForm(newContract(ctx, contracts.length ? '' : until))}>Add contract</Button>}>
      {form && <ContractForm key={form.editing ?? form.from} client={d} start={form} kept={kept} onDone={() => setForm(null)} />}
      {contracts.length ? (
        <ul aria-label="Contracts" className="m-0 list-none p-0">
          {contracts.map((c) => {
            const { status, tone } = contractStanding(d, c, ctx);

            return (
              <li key={c.id} aria-label={`${c.what}, ${datesOf(c)}`} className={ROW}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="m-0 text-[13px] font-semibold break-words">{c.what}</p>
                    <p className="m-0 text-[13px] text-ink-2 tabular-nums">{datesOf(c)}</p>
                  </div>
                  <StatusPill status={status} tone={tone} />
                </div>
                {c.note && <p className="m-0 text-[13px] [overflow-wrap:anywhere] whitespace-pre-line text-ink-2">{c.note}</p>}
                {c.file ? <FileLine file={c.file} onOpen={() => void kept.open(c.file!)} /> : <p className="m-0 text-xs text-ink-2">No signed copy yet.</p>}
                {!form && (
                  <div className="flex flex-wrap gap-2">
                    {canRenew(d, c) && <Button size="sm" onClick={() => setForm(renewalOf(c, ctx))}>Renew…</Button>}
                    <Button size="sm" kind="quiet" aria-label={`Edit the ${c.what} contract`} onClick={() => setForm(contractDraftOf(c))}>Edit</Button>
                    <Button size="sm" kind="quiet" aria-label={`Remove the ${c.what} contract`} onClick={() => remove(c)}>Remove…</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : !form && <p className="m-0 text-[13px] text-ink-2">No contract yet.</p>}
    </Part>
  );
}

function Papers({ client: d }: { client: DirectoryRecord }) {
  const { ctx } = useKeystone();
  const confirm = useConfirm();
  const kept = useKeptFiles();
  const [adding, setAdding] = useState(false);
  const papers = papersOf(d);

  return (
    <Part title="Documents" action={!adding && kept.stored && <Button size="sm" onClick={() => setAdding(true)}>Add document</Button>}>
      {adding && <PaperForm client={d} kept={kept} onDone={() => setAdding(false)} />}
      {papers.length ? (
        <ul aria-label="Documents" className="m-0 list-none p-0">
          {papers.map((p) => {
            const standing = paperStanding(p, ctx);

            return (
              <li key={p.file.path} aria-label={p.what} className={ROW}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 min-w-0 text-[13px] break-words">
                    <span className="font-semibold">{p.what}</span>
                    {p.until && <span className="text-ink-2 tabular-nums"> · valid until {shortDate(p.until)}</span>}
                  </p>
                  <div className="flex items-center gap-2">
                    {standing && <StatusPill {...standing} />}
                    <Button
                      size="sm" kind="quiet" aria-label={`Remove ${p.what}`} disabled={kept.busy !== null}
                      onClick={() => confirm({
                        title: `Remove ${p.what}?`, body: `${p.file.name} is deleted with it.`, confirm: 'Remove document', danger: true,
                        onConfirm: () => void kept.remove('paper', [p.file], (s, c) => removePaper(s, d.code, p.file.path, c)),
                      })}
                    >
                      Remove…
                    </Button>
                  </div>
                </div>
                <FileLine file={p.file} onOpen={() => void kept.open(p.file)} />
              </li>
            );
          })}
        </ul>
      ) : !adding && <p className="m-0 text-[13px] text-ink-2">IDs, permits and registrations go here.</p>}
      <NoStorage stored={kept.stored} />
    </Part>
  );
}

/** What billing keeps of a client, for whoever's role opens Billing Statements; nothing without it. */
export function useBilling() {
  const { ctx } = useKeystone();
  const app = useModuleApp();
  const service = app.service(SERVICES.clientBilling);

  return app.has('billing') && !ctx.who?.withheld?.includes('bs') ? service : undefined;
}

function Billing({ client: d }: { client: DirectoryRecord }) {
  const { state, run } = useKeystone();
  const app = useModuleApp();
  const billing = useBilling();

  if (!billing) return null;
  const { statements, owed, monthly } = billing.account(state, d.name);
  // The contracts say when billing them stops: told apart from what billing goes by, and put right with a tap.
  const ends = lastDay(contractsOf(d));

  return (
    <Part title="Billing" action={<Button size="sm" onClick={() => app.go('billing')}>Billing Statements</Button>}>
      {monthly && (
        <p className="m-0 text-[13px] text-ink-2">
          Billed every month {monthly.until ? `until ${shortDate(monthly.until)}` : 'until it is stopped'}{monthly.next ? `; next on ${shortDate(monthly.next)}` : ''}.
        </p>
      )}
      {monthly && ends && ends !== monthly.until && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 text-[13px] text-warn">Their contract ends {shortDate(ends)}.</p>
          <Button size="sm" onClick={() => run((s, c) => billing.billUntil(s, monthly.id, ends, c))}>Bill until {shortDate(ends)}</Button>
        </div>
      )}
      {statements.length ? (
        <>
          <p className="m-0 text-[13px]">{owed ? <><span className="font-semibold">{peso(owed)}</span> not paid yet</> : 'Nothing owed'}, {count(statements.length, 'statement')} so far.</p>
          <ul aria-label="Latest statements" className="m-0 list-none p-0">
            {statements.slice(0, LATEST).map((b) => (
              <li key={b.no} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2 text-[13px] first:border-t-0">
                <span className="min-w-0 tabular-nums"><span className="font-semibold">{peso(b.amount)}</span> <span className="text-ink-2">· {b.no} · due {shortDate(b.due)}</span></span>
                <StatusPill status={b.status} tone={b.tone} />
              </li>
            ))}
          </ul>
        </>
      ) : <p className="m-0 text-[13px] text-ink-2">Not billed under this name yet.</p>}
    </Part>
  );
}

/** Everything kept of one client. */
export function ClientRecord({ client: d, onEdit }: { client: DirectoryRecord; onEdit: () => void }) {
  const { state, ctx } = useKeystone();
  const billing = useBilling();
  const { status, tone } = clientStanding(d, ctx);

  const facts: [label: string, value: ReactNode][] = [
    ['Contact', d.attention],
    ['Phone', d.phone && <a className={LINK} href={`tel:${d.phone.replace(/[^\d+]/g, '')}`}>{d.phone}</a>],
    ['Email', d.email && <a className={LINK} href={`mailto:${d.email}`}>{d.email}</a>],
    ['Address', d.detail],
    ['TIN', d.tin],
    ['Tax', `${d.vat ? 'VAT-registered' : 'Not VAT-registered'}${d.ewt ? ', withholds EWT' : ''}`],
    ['Notes', d.note],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill status={status} tone={tone} />
        <Button size="sm" onClick={onEdit}>Edit details</Button>
      </div>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
        {facts.map(([label, value]) => value && <div key={label} className="contents"><dt className="text-ink-2">{label}</dt><dd className="m-0 [overflow-wrap:anywhere] whitespace-pre-line">{value}</dd></div>)}
      </dl>
      <Contracts client={d} until={billing?.account(state, d.name).monthly?.until} />
      <Papers client={d} />
      <Billing client={d} />
    </div>
  );
}
