import { forwardRef } from 'react';
import { amountInWords, longDate, peso, type Company, type CompanyDetails } from '@keystone/core';
import { amountColumn, eSignedBy, Letterhead, Lines, Meta, orDash, paperLabel, Sheet, Signatures, usePaperPart, type ESigns } from '@keystone/kit';
import { neededBy, proposalTotal, type Proposal } from './rules';

// The budget proposal as it is handed to the CEO (docs/adr/0059): what it is, why, the plan, the budget with its total
// in figures and in words, and who prepared it and who approves it. Where it stands once its budget is asked for is
// said under the signatures, so a paper printed before the answer says so.

type Props = {
  proposal: Proposal;
  company: Company & Pick<CompanyDetails, 'signatures'>;
  /** Where its request for funds stands: "Pending", "Approved"…; absent until its budget is asked for. */
  standing?: string;
  /** Which signatories sign with their kept e-signature (docs/adr/0061). Approved by is signed by hand. */
  eSigns?: ESigns;
};

export const PROPOSAL_ESIGNS: ESigns = { preparedBy: true };

/** A heading and a paragraph of what was typed, its line breaks kept. Nothing when nothing was. */
function Block({ label, text, part }: { label: string; text: string; part: string }) {
  const mark = usePaperPart();

  if (!text) return null;

  return (
    <section {...mark(part)} className="mb-3">
      <p className={`m-0 mb-1 ${paperLabel}`}>{label}</p>
      <p className="m-0 text-[12px] whitespace-pre-line text-pretty">{text}</p>
    </section>
  );
}

export const ProposalPaper = forwardRef<HTMLElement, Props>(function ProposalPaper({ proposal: p, company, standing, eSigns = PROPOSAL_ESIGNS }, ref) {
  const total = proposalTotal(p);
  const mark = usePaperPart();

  return (
    <Sheet ref={ref} label={`Budget proposal ${p.no}`}>
      <Letterhead company={company} title="Budget Proposal" no={p.no} date={longDate(p.date)} />

      <Meta rows={[['Proposal', orDash(p.title), true, 'title'], ['Prepared by', orDash(p.preparedBy), true, 'preparedBy'], ['Needed by', neededBy(p), false, 'by']]} />

      <Block label="Purpose" text={p.purpose} part="purpose" />
      <Block label="Plan" text={p.plan} part="plan" />

      <div {...mark('lines')} className="mb-3 flex items-baseline justify-between gap-4 border border-paper-ink px-2.5 py-1.5">
        <span className={paperLabel}>Budget</span>
        <span className="text-right">
          <span className="block text-sm font-bold tabular-nums">{peso(total)}</span>
          {total > 0 && <span className="block text-[11px] font-medium text-pretty">{amountInWords(total)}</span>}
        </span>
      </div>

      <Lines columns={[{ header: 'Item', cell: (l) => l.desc }, amountColumn()]} lines={p.lines} empty="No budget lines yet." footer={[['Total', peso(total), true]]} part="lines" />

      <Signatures
        signed={eSignedBy(company, eSigns)}
        names={[[p.preparedBy, 'Prepared by', '', 'preparedBy'], ['', 'Approved by']]}
      />
      {standing && p.request && <p className="m-0 mt-3 text-[11px] font-medium text-pretty">Budget asked for in Keystone as {p.request}: {standing.toLowerCase()}.</p>}
    </Sheet>
  );
});
