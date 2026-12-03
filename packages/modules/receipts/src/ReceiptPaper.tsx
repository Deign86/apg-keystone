import { forwardRef, type ReactNode } from 'react';
import { amountInWords, longDate, peso, toCentavos, type Company, type CompanyDetails } from '@keystone/core';
import { eSignedBy, Letterhead, Lines, Meta, orDash, paperHeading, paperLabel, paperValue, SignatureImage, Sheet, usePaperPart, type ESigns } from '@keystone/kit';
import { PAY_MODES, PENDING, receiptTotal, type Receipt } from './rules';

// The acknowledgement receipt (docs/adr/0054), as the company's form lays it out on one A4 page: the receipt's numbers,
// who paid, the particulars and their total in figures and words, how it was paid, the remarks, the acknowledgement,
// who received it, and the note that it is not an official receipt.

/** The receiver signs as on every signed paper (docs/adr/0060, 0061): with their kept signature, unless unticked. */
type Props = { receipt: Receipt; company: Company & Pick<CompanyDetails, 'signatures'>; eSigns?: ESigns };

export const RECEIPT_ESIGNS: ESigns = { receivedBy: true };

/** A section's heading, in the paper's gold, as the form heads each part. */
function Heading({ children, part }: { children: string; part?: string }) {
  const mark = usePaperPart();

  return <p {...mark(part)} className={`m-0 mt-3 mb-1 ${paperHeading}`}>{children}</p>;
}

const date = (d: string) => (d ? longDate(d) : '');

/**
 * One signature block, as the form lays two side by side: the line to sign over (with an e-signature over it when
 * there is one), then whom it signs for, who signs and as what, in bold, and under them what the block is, in grey.
 */
function SignBlock({ lines, role, signature, who, part, children }: {
  lines: string[]; role: string; signature?: string; who?: string; part?: string; children?: ReactNode;
}) {
  const mark = usePaperPart();

  return (
    <div {...mark(part)} className="relative border-t border-paper-ink pt-1 text-[11px]">
      {signature && who && <SignatureImage src={signature} who={who} />}
      {lines.filter(Boolean).map((l, i) => <p key={i} className={`m-0 ${paperValue}`}>{l}</p>)}
      <p className={`m-0 mt-0.5 ${paperLabel}`}>{role}</p>
      {children}
    </div>
  );
}

/** The email, free to break before its `@` when it is too long for its box, so it wraps at the address's seam. */
const email = (e: string) => {
  const at = e.indexOf('@');

  return at > 0 ? <>{e.slice(0, at)}<wbr />{e.slice(at)}</> : orDash(e);
};

export const ReceiptPaper = forwardRef<HTMLElement, Props>(function ReceiptPaper({ receipt: r, company, eSigns = RECEIPT_ESIGNS }, ref) {
  const total = receiptTotal(r);
  const mark = usePaperPart();
  const signature = eSignedBy(company, eSigns)(r.receivedBy, 'Received by', 'receivedBy');

  return (
    <Sheet ref={ref} label={`Acknowledgement receipt ${r.no}`}>
      <Letterhead company={company} title="Acknowledgement Receipt" no={r.no} date={date(r.date)} />

      <Meta rows={[['Receipt No.', orDash(r.no), true, 'no'], ['Date', orDash(date(r.date)), false, 'date'], ['Transaction No.', orDash(r.transaction), false, 'transaction'], ['Reference', orDash(r.reference), false, 'reference']]} />

      <Heading part="payor">Client information</Heading>
      <Meta rows={[['Client / Payor name', orDash(r.payor), true, 'payor'], ['Company name', orDash(r.company), false, 'company'], ['Contact number', orDash(r.contact), false, 'contact'], ['Email', email(r.email), false, 'email']]} />

      <Heading part="lines">Payment details</Heading>
      <Lines
        // A particular still to be paid reads PENDING for its amount, and is not in the total.
        columns={[{ header: 'Particulars', cell: (l) => l.desc }, { header: 'Amount', figure: true, cell: (l) => ('pending' in l && l.pending ? PENDING : peso(toCentavos(l.amt))) }]}
        lines={r.lines}
        empty="No particulars listed yet."
        footer={[['Total amount received', peso(total), true]]}
        part="lines"
      />
      <p {...mark('lines')} className="m-0 mb-1 text-[11px] font-medium text-pretty">
        <span className="font-semibold">Amount in words: </span>{total > 0 ? amountInWords(total) : ''}
      </p>

      <Heading part="mode">Mode of payment</Heading>
      {/* The way it was paid in bold capitals, the others as they are, as the form lists them. */}
      <ul {...mark('mode')} aria-label="Mode of payment" className="m-0 mb-1.5 flex list-none flex-wrap gap-x-12 gap-y-1 py-0 pr-0 pl-4 text-[12px]">
        {PAY_MODES.map((m) => (
          <li key={m} className={m === r.mode ? paperValue : ''}>
            {m}<span className="sr-only">{m === r.mode ? ', ticked' : ''}</span>
          </li>
        ))}
      </ul>
      <Meta rows={[
        ['Payment reference / Transaction ID', orDash(r.paymentRef), false, 'paymentRef'], ['Bank / Payment channel', orDash(r.channel), false, 'channel'],
        ['Check No.', orDash(r.check), false, 'check'], ['Check date', orDash(date(r.checkDate)), false, 'checkDate'],
      ]}
      />

      <Heading part="remarks">Transaction remarks</Heading>
      <p {...mark('remarks')} className={`m-0 min-h-8 border-b border-paper-line pb-1 text-[12px] whitespace-pre-line ${paperValue}`}>{r.remarks}</p>

      <Heading>Acknowledgement</Heading>
      <p className="m-0 text-[12px] text-pretty">
        This is to acknowledge receipt of the amount stated above from the client/payor for the particulars and transaction
        described herein. For checks and bank transfers, receipt is subject to successful clearing and verification.
      </p>

      {/* Two to sign: the company that received it, and the client who paid, each for their own side. */}
      <div className="mt-24 grid break-inside-avoid grid-cols-2 gap-16">
        <SignBlock lines={[company.name, r.receivedBy, r.position]} role="Received by" signature={signature} who={r.receivedBy} part="receivedBy">
          <p {...mark('receivedOn')} className="m-0 mt-2 text-[11px] font-bold">Date: <span className={paperValue}>{date(r.receivedOn)}</span></p>
        </SignBlock>
        <SignBlock lines={[r.company || r.payor, r.clientRep, r.clientPosition]} role="Client / Payor" part="clientRep" />
      </div>

      <p className="m-0 mt-10 text-[11px] text-pretty text-paper-muted">
        Note: This acknowledgement receipt is proof of payment received and is not, by itself, an Official Receipt or Invoice
        for tax purposes.
      </p>
    </Sheet>
  );
});
