import { Button, EmptyState, Field, FieldRow, Panel, Register, ScreenHeader, SelectInput, StatusPill, Tabs, TextArea, TextInput, useConfirm, type Column, type Refusal } from '@keystone/ui';
import { useCallback, useMemo, useRef, useState } from 'react';
import { companyOf, peso, SERVICES, shortDate, signerOf } from '@keystone/core';
import { ESignChecks, Fills, FormCard, LineEditor, printElement, SaveDraftButton, SavedDrafts, savePdf, useDraft, useESigns, useKeystone, useModuleApp, useSavedDrafts, Workspace, type ModuleDef } from '@keystone/kit';
import { ChartPie } from 'lucide-react';
import {
  askForFunds, askRefusal, deleteProposal, ID, newProposal, proposalDocuments, proposalDraftBlank, proposalDraftFrom, proposalDraftOf, proposalLock, proposalOf,
  proposalPreview, proposalsLine, proposalsOf, proposalStanding, proposalTotal, PROPOSER, rememberedBudget, saveProposal, TAG, type Proposal,
} from './rules';
import { PROPOSAL_ESIGNS, ProposalPaper } from './ProposalPaper';

/** The form's draft key; Overview's "New budget proposal" sets it through ModuleApp.setDraft. */
const DRAFT = `${ID}.draft`;

/** The screen's two tabs: the proposals, and the form with its paper. */
type View = 'register' | 'entry';

const VIEW = `${ID}.view`;

const WHEN = [{ value: 'asap', label: 'As soon as possible' }, { value: 'date', label: 'By a date' }];

const pdfName = (p: Proposal) => `${p.no} budget proposal.pdf`;

function Proposals() {
  const { state, ctx, run, notify, files } = useKeystone();
  const app = useModuleApp();
  const confirm = useConfirm();
  // Requests for Funds, which files and follows the request a proposal asks for its budget with. Without it, a proposal
  // is still written and printed.
  const funds = app.service(SERVICES.fundRequests);
  const [draft, setDraft] = useDraft(DRAFT, () => newProposal(ctx));
  const [eSigns, setESign] = useESigns(ID, PROPOSAL_ESIGNS);
  const [view, setView] = useDraft<View>(VIEW, () => 'register');

  // A proposal is its author's, so its drafts are too (docs/adr/0041).
  const drafts = useSavedDrafts(draft, setDraft, {
    module: ID, private: true, title: (d) => `${d.title.trim() || 'No title yet'} · ${peso(proposalTotal(proposalPreview(state, d, ctx)))}`,
    blank: proposalDraftBlank, restore: (d) => proposalDraftFrom(ctx, d),
  });

  const [error, setError] = useState<Refusal | null>(null);
  const paper = useRef<HTMLElement>(null);
  const mine = proposalsOf(state, ctx);
  const editing = draft.editing ? proposalOf(state, draft.editing) : undefined;
  const locked = editing ? proposalLock(state, editing, ctx, funds) : null;
  const shown = useMemo(() => (locked && editing ? proposalDraftOf(editing) : draft), [locked, editing, draft]);
  const live = locked && editing ? editing : proposalPreview(state, draft, ctx);
  const remembered = useMemo(() => rememberedBudget(state, ctx), [state, ctx]);
  const standingOf = (p: Proposal) => proposalStanding(state, p, funds);

  const open = (p: Proposal) => { setDraft(proposalDraftOf(p)); setError(null); setView('entry'); };
  const fresh = () => { setDraft(newProposal(ctx)); setError(null); };

  const save = useCallback(() => {
    const r = run((s, c) => saveProposal(s, draft, c, funds));
    setError(r.ok ? null : r);

    if (!r.ok) return;
    drafts.finish(draft);
    // The form keeps the proposal it saved, ready to print or to ask for its budget.
    setDraft(proposalDraftOf(r.record));
  }, [run, draft, funds, drafts, setDraft]);

  const ask = (p: Proposal) => confirm({
    title: `Ask for ${p.no}'s budget?`,
    body: `${peso(proposalTotal(p))} for “${p.title}”, needed ${p.by ? `by ${shortDate(p.by)}` : 'as soon as possible'}. It is filed in Requests for Funds for the CEO to approve, paid the way your requests are, and every member sees the request there. This proposal stays yours.`,
    confirm: 'Ask for funds',
    onConfirm: () => {
      const r = run((s, c) => askForFunds(s, p.no, c, funds));

      if (!r.ok) setError(r);
      else if (draft.editing === p.no) setDraft(proposalDraftOf(r.record));
    },
  });

  const remove = (p: Proposal) => confirm({
    title: `Delete ${p.no}?`,
    body: `“${p.title}” is deleted, with its budget.${p.request ? ` ${p.request} stays in Requests for Funds.` : ''} This cannot be undone.`,
    confirm: 'Delete', danger: true,
    onConfirm: () => {
      const r = run((s, c) => deleteProposal(s, p.no, c));

      if (r.ok && draft.editing === p.no) fresh();
    },
  });

  const columns: Column<Proposal>[] = [
    { key: 'no', header: 'BP No.', width: 120, cell: (p) => <span className="font-semibold text-gold-bright tabular-nums">{p.no}</span> },
    { key: 'date', header: 'Written', width: 104, cell: (p) => <span className="text-ink-2 tabular-nums">{shortDate(p.date)}</span> },
    { key: 'title', header: 'Proposal', cell: (p) => <>{p.title}<span className="block text-xs text-pretty text-ink-2">{p.purpose}</span></> },
    { key: 'amount', header: 'Budget', width: 128, align: 'right', cell: (p) => <span className="font-semibold">{peso(proposalTotal(p))}</span> },
    { key: 'by', header: 'Needed by', width: 120, detail: true, cell: (p) => <span className="tabular-nums">{p.by ? shortDate(p.by) : 'ASAP'}</span> },
    {
      key: 'funds', header: 'Funds', width: 150, align: 'right', cell: (p) => {
        const st = standingOf(p);

        return <span className="flex flex-col items-end gap-0.5"><StatusPill status={st.status} tone={st.tone} />{p.request && <span className="text-xs text-ink-2 tabular-nums">{p.request}</span>}</span>;
      },
    },
  ];

  const standing = editing?.request ? standingOf(editing) : undefined;
  const asking = editing ? askRefusal(state, editing, ctx, funds) : 'Save the proposal first.';

  const form = (
    <FormCard
      id="bp-form"
      holds={editing && { label: editing.no, find: (s) => proposalOf(s, editing.no) }}
      eyebrow="Budget proposal"
      title={editing ? `${locked ? 'Viewing' : 'Editing'} ${editing.no}` : 'New proposal'}
      onSubmit={save}
      error={error}
      actions={<>
        {editing && <Button onClick={() => paper.current && printElement(paper.current)}>Print</Button>}
        {editing && <Button onClick={() => paper.current && savePdf(paper.current, pdfName(editing), files).then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'))}>Export PDF</Button>}
        {editing?.request && app.has('funds') && <Button onClick={() => app.go('funds')}>Open Requests for Funds</Button>}
        {!locked && <SaveDraftButton drafts={drafts} />}
        {editing && !asking && <Button onClick={() => ask(editing)}>Ask for funds…</Button>}
        {locked
          ? <Button onClick={fresh}>New proposal</Button>
          : <Button kind="primary" type="submit">{editing ? 'Save changes' : 'Save proposal'}</Button>}
      </>}
    >
      {locked && <p className="m-0 text-[13px] text-pretty text-ink-2">{locked}</p>}
      {standing && editing?.request && (
        <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-pretty">
          <StatusPill status={standing.status} tone={standing.tone} />
          <span>{editing.request} in Requests for Funds{standing.note ? `. The CEO wrote: “${standing.note}”` : '.'}</span>
        </p>
      )}
      {editing && !funds && <p className="m-0 text-[13px] text-pretty text-ink-2">Requests for Funds is not installed, so a budget cannot be asked for from here. The proposal still prints.</p>}
      <fieldset disabled={!!locked} className="m-0 flex min-w-0 flex-col gap-3.5 border-0 p-0">
        <Fills part="title">
          <Field name="title" label="Title" hint="What the proposal is, in a few words: Year-end party, New hire onboarding kits.">
            <TextInput value={shown.title} onChange={(title) => setDraft({ ...draft, title })} />
          </Field>
        </Fills>
        <Fills part="purpose">
          <Field name="purpose" label="Purpose" hint="Why it is needed, and what it will do for the company.">
            <TextArea value={shown.purpose} onChange={(purpose) => setDraft({ ...draft, purpose })} />
          </Field>
        </Fills>
        <Fills part="plan">
          <Field name="plan" label="Plan" hint="Optional. What will be done, when, and who is involved.">
            <TextArea value={shown.plan} onChange={(plan) => setDraft({ ...draft, plan })} />
          </Field>
        </Fills>
        <Fills part="lines"><LineEditor title="Budget" lines={shown.lines} remembered={remembered} onChange={(lines) => setDraft({ ...draft, lines })} /></Fills>
        <p className="m-0 text-right font-display text-lg font-semibold text-gold-bright tabular-nums" aria-live="polite">
          <span className="sr-only">Total </span>{peso(proposalTotal(live))}
        </p>
        <FieldRow>
          <Fills part="by">
            <Field label="Needed by"><SelectInput value={shown.when} onChange={(when) => setDraft({ ...draft, when: when === 'date' ? 'date' : 'asap' })} options={WHEN} /></Field>
            {shown.when === 'date' && <Field name="by" label="Date needed"><TextInput type="date" value={shown.by} onChange={(by) => setDraft({ ...draft, by })} /></Field>}
          </Fills>
        </FieldRow>
        <Fills part="preparedBy">
          <Field name="preparedBy" label="Prepared by" hint={ctx.who ? 'Your signature on Company Details, or the name on your Keystone account.' : 'Nobody signs in on this computer, so type your name.'}>
            <TextInput capitalize readOnly={!!ctx.who} value={ctx.who && !editing ? signerOf(ctx) ?? '' : shown.preparedBy} onChange={(preparedBy) => setDraft({ ...draft, preparedBy })} />
          </Field>
        </Fills>
      </fieldset>
      {/* Outside the locked fieldset: a saved proposal is still printed, signed or not. */}
      <ESignChecks lines={[['preparedBy', 'Prepared by', ctx.who && !editing ? signerOf(ctx) ?? '' : shown.preparedBy]]} eSigns={eSigns} onChange={setESign} />
    </FormCard>
  );

  return (
    <>
      <ScreenHeader
        eyebrow="Your own"
        title="Budget Proposals"
        line={proposalsLine(state, ctx, funds)}
        actions={<Button onClick={() => { fresh(); setView('entry'); }}>New proposal</Button>}
      />
      <Tabs<View>
        label="Budget proposals"
        value={view}
        onChange={setView}
        tabs={[
          {
            value: 'register',
            label: 'Proposals',
            note: mine.length,
            panel: (
              <>
                <SavedDrafts drafts={drafts} noun="proposal" onOpen={() => { setError(null); setView('entry'); }} />
                <Panel>
                  <Register
                    label="Budget proposals"
                    columns={columns}
                    rows={mine}
                    rowKey={(p) => p.no}
                    rowLabel={(p) => `${p.no}, ${p.title}`}
                    onOpen={open}
                    actions={(p) => [
                      { label: proposalLock(state, p, ctx, funds) ? 'View' : 'Edit', onSelect: () => open(p) },
                      { label: 'Ask for funds…', disabled: !!askRefusal(state, p, ctx, funds), onSelect: () => ask(p) },
                      { label: 'Delete…', danger: true, onSelect: () => remove(p) },
                    ]}
                    empty={<EmptyState text="No proposals yet." action={<Button size="sm" kind="primary" onClick={() => { fresh(); setView('entry'); }}>Write a proposal</Button>} />}
                  />
                </Panel>
              </>
            ),
          },
          {
            value: 'entry',
            label: 'Proposal',
            note: editing ? editing.no : 'New',
            panel: <Workspace form={form} preview={<ProposalPaper ref={paper} proposal={live} company={companyOf(state)} standing={standing?.status} eSigns={eSigns} />} previewTitle="Budget proposal" previewNote={locked ? 'As saved' : 'Updates as you type'} />,
          },
        ]}
      />
    </>
  );
}

export const proposalsModule: ModuleDef = {
  id: ID,
  title: 'Budget Proposals',
  blurb: 'Your own proposals for the CEO: the purpose, the plan and the budget, printed, and asked for through Requests for Funds.',
  // After Requests for Funds, which its budgets are asked through.
  order: 2.6,
  section: 'finance',
  icon: ChartPie,
  onHome: true,
  stat: (s, ctx) => ['Your proposals', String(proposalsOf(s, ctx).length)],
  create: { label: 'New budget proposal', run: (app) => { app.setDraft(DRAFT, newProposal(app.ctx)); app.setDraft<View>(VIEW, 'entry'); app.go(ID); } },
  logTags: { [TAG]: 'Budget proposals' },
  documents: proposalDocuments,
  grant: PROPOSER,
  Screen: Proposals,
};
