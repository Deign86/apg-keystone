import { forwardRef, type ReactNode } from 'react';
import { DASH, peso, periodLabel, type Centavos, type Company, type CompanyDetails } from '@keystone/core';
import { eSignedBy, FitWidth, LandscapePage, Letterhead, Meta, Sheet, Signatures, orDash, paperHeading, paperStripe, type ESigns } from '@keystone/kit';
import { totalOf, type Cutoff, type PayKey, type PayLine } from './rules';

// These documents only lay out the fields of a Pay (./pay.ts). They add up nothing themselves: the payslip's late and
// half-day lines sit under deductions, so its totals are the engine's `earnings` and `totalDeductions`.

// The two documents a cut-off produces, laid out as the HR supervisor's spreadsheet lays them out: the payroll sheet
// everyone signs, and one payslip per employee.

/** Who signs the payroll's papers, picked on the screen (docs/adr/0063). Blank, a line is left to fill in by hand. */
export interface PayrollSigners { prepared: string; checked: string; approved: string }

const NO_SIGNERS: PayrollSigners = { prepared: '', checked: '', approved: '' };

/**
 * Pay is signed for by hand, as a fund transfer is (docs/adr/0051): each line prints its kept e-signature only once
 * ticked on the screen (docs/adr/0061, 0063). `employee` is the employee's own line on their payslip.
 */
export const PAYROLL_ESIGNS: ESigns = { prepared: false, checked: false, approved: false, employee: false };

type Signed = { company: Company & Pick<CompanyDetails, 'signatures'>; signers?: PayrollSigners; eSigns?: ESigns };

/** "7,068.00", or a dash for nothing, as on the sheet. */
const figure = (c: Centavos) => (c ? peso(c).replace('₱', '') : DASH);

interface SheetColumn { header: string; cell: (l: PayLine) => ReactNode; total?: PayKey }

// 24 columns, wider than even a landscape A4 at their narrowest: the sheet is printed on its side, and the table shrinks
// to fit across it (FitWidth), on screen as on paper. Each row keeps to one line, so a long payroll still fits one page.
const COLUMNS: SheetColumn[] = [
  { header: 'Employee no.', cell: (l) => orDash(l.setup.empNo) },
  { header: 'Employee name', cell: (l) => l.name },
  { header: 'Cut-off rate', cell: (l) => figure(l.pay.cutoffRate), total: 'cutoffRate' },
  { header: 'Daily rate', cell: (l) => figure(l.pay.daily) },
  { header: 'Standard days', cell: (l) => l.pay.scheduled },
  { header: 'Days worked', cell: (l) => l.pay.paidDays },
  { header: 'Basic', cell: (l) => figure(l.pay.basic), total: 'basic' },
  { header: 'Special holiday (30%)', cell: (l) => figure(l.pay.specialHoliday), total: 'specialHoliday' },
  { header: 'Regular holiday (100%)', cell: (l) => figure(l.pay.regularHoliday), total: 'regularHoliday' },
  { header: 'Total compensation', cell: (l) => figure(l.pay.compensation), total: 'compensation' },
  { header: 'Incentives allowance', cell: (l) => figure(l.pay.incentive), total: 'incentive' },
  { header: 'HRA', cell: (l) => figure(l.pay.housing), total: 'housing' },
  { header: 'Special allowance', cell: (l) => figure(l.pay.specialAllowance), total: 'specialAllowance' },
  { header: 'Total allowance', cell: (l) => figure(l.pay.allowances), total: 'allowances' },
  { header: 'Late', cell: (l) => figure(l.pay.lateness), total: 'lateness' },
  { header: 'Undertime', cell: (l) => figure(l.pay.undertime), total: 'undertime' },
  { header: 'Half day', cell: (l) => figure(l.pay.halfDay), total: 'halfDay' },
  { header: 'Absent', cell: (l) => figure(l.pay.absentAmount), total: 'absentAmount' },
  { header: 'Overtime', cell: (l) => figure(l.pay.overtime), total: 'overtime' },
  { header: 'Adjustment', cell: (l) => figure(l.pay.adjustment), total: 'adjustment' },
  { header: 'Gross compensation', cell: (l) => figure(l.pay.gross), total: 'gross' },
  { header: 'Deductions', cell: (l) => figure(l.pay.deductions), total: 'deductions' },
  { header: 'Net pay', cell: (l) => figure(l.pay.net), total: 'net' },
  { header: 'Signature', cell: () => '' },
];

export const PayrollSheet = forwardRef<HTMLDivElement, { cutoff: Cutoff } & Signed>(function PayrollSheet({ cutoff, company, signers = NO_SIGNERS, eSigns = PAYROLL_ESIGNS }, ref) {
  const label = periodLabel(cutoff.period);

  return (
    <LandscapePage ref={ref} label={`Payroll sheet, ${label}`}>
      <Letterhead company={company} title="Payroll" no={label} date={cutoff.closed ? `Closed ${cutoff.closed.slice(0, 10)}` : 'Open'} />
      <FitWidth>
        <table className="w-full border-collapse text-[11px] leading-tight">
          <thead>
            <tr className="border-y border-paper-ink bg-paper-tint align-bottom text-paper-gold">
              {COLUMNS.map((c, i) => <th key={c.header} className={`px-1 py-1 font-semibold uppercase ${i > 1 ? 'text-right' : 'text-left'}`}>{c.header}</th>)}
            </tr>
          </thead>
          <tbody>
            {cutoff.lines.map((l, n) => (
              <tr key={l.setup.emp} className={`border-b border-paper-rule ${paperStripe(n)}`}>
                {COLUMNS.map((c, i) => <td key={c.header} className={`px-1 py-1.5 whitespace-nowrap ${i > 1 ? 'text-right tabular-nums' : ''} ${c.header === 'Signature' ? 'min-w-20' : ''}`}>{c.cell(l)}</td>)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-y border-paper-ink bg-paper-tint font-bold">
              {COLUMNS.map((c, i) => <td key={c.header} className={`px-1 py-1.5 ${i > 1 ? 'text-right tabular-nums whitespace-nowrap' : ''} ${i === 0 ? paperHeading : ''}`}>{i === 0 ? 'Total' : c.total ? figure(totalOf(cutoff, c.total)) : ''}</td>)}
            </tr>
          </tfoot>
        </table>
      </FitWidth>
      <Signatures signed={eSignedBy(company, eSigns)} names={[[signers.prepared, 'Prepared by', '', 'prepared'], [signers.checked, 'Checked by', '', 'checked'], [signers.approved, 'Approved by', '', 'approved']]} />
    </LandscapePage>
  );
});

/** One of the payslip's two tables, ruled as the check voucher is, padded to `rows` so the two totals line up. */
function Rows({ title, rows, total, pad }: { title: string; rows: [string, Centavos][]; total: [string, Centavos]; pad: number }) {
  return (
    <table className="w-full self-start border-collapse border border-paper-ink">
      <thead>
        <tr className={`border-b border-paper-line bg-paper-tint ${paperHeading}`}>
          <th className="px-2.5 py-1.5 text-left font-semibold">{title}</th>
          <th className="border-l border-paper-line px-2.5 py-1.5 text-right font-semibold">Amount</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-paper-rule">
            <td className="px-2.5 py-1.5">{k}</td>
            <td className="border-l border-paper-line px-2.5 py-1.5 text-right tabular-nums">{figure(v)}</td>
          </tr>
        ))}
        {Array.from({ length: Math.max(0, pad - rows.length) }, (_, i) => (
          <tr key={`blank-${i}`} aria-hidden="true" className="border-b border-paper-rule">
            <td className="px-2.5 py-1.5">&nbsp;</td>
            <td className="border-l border-paper-line px-2.5 py-1.5" />
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-paper-ink bg-paper-tint">
          <td className={`px-2.5 py-1.5 ${paperHeading}`}>{total[0]}</td>
          <td className="border-l border-paper-line px-2.5 py-1.5 text-right font-bold tabular-nums">{peso(total[1])}</td>
        </tr>
      </tfoot>
    </table>
  );
}

export const Payslip = forwardRef<HTMLDivElement, { line: PayLine; cutoff: Cutoff } & Signed>(function Payslip({ line, cutoff, company, signers = NO_SIGNERS, eSigns = PAYROLL_ESIGNS }, ref) {
  const p = line.pay;
  const label = periodLabel(cutoff.period);
  const adjusted = (amount: Centavos): [string, Centavos] => [`Adjustment: ${line.edit?.reason ?? ''}`, amount];

  return (
    <Sheet ref={ref} label={`Payslip, ${line.name}, ${label}`}>
      <Letterhead company={company} title="Payslip" no={label} />
      <Meta rows={[
        ['Employee ID', orDash(line.setup.empNo)], ['Bank', line.setup.bank || 'Cash'],
        ['Employee name', line.name, true], ['Account no.', orDash(line.setup.account)],
        ['Designation', orDash(line.position)], ['Standard working days', p.scheduled],
        ['Department', orDash(line.dept)], ['Paid days', p.paidDays],
        ['TIN', orDash(line.tin)], ['LWOP days', p.absent],
        ['Rate per day', peso(p.daily)], ['Half days', p.halfDays],
      ]} />
      <div className="mt-2 grid grid-cols-2 gap-4">
        <Rows
          title="Earnings"
          rows={[
            ['Basic', p.basic], ['HRA', p.housing], ['Incentives allowance', p.incentive], ['Special allowance', p.specialAllowance],
            ['Regular holiday', p.regularHoliday], ['Special holiday', p.specialHoliday], ['Overtime pay', p.overtime],
            ...(p.adjustment > 0 ? [adjusted(p.adjustment)] : []),
          ]}
          total={['Total earnings', p.earnings]}
          pad={p.adjustment ? 8 : 7}
        />
        <Rows
          title="Deductions"
          rows={[
            ['SSS employee share', p.sss], ['PhilHealth employee share', p.philhealth], ['Pag-IBIG employee share', p.pagibig],
            ['Salary advance', p.advance], ['Late', p.lateness], ['Undertime', p.undertime], ['Half day', p.halfDay],
            ...(p.adjustment < 0 ? [adjusted(-p.adjustment)] : []),
          ]}
          total={['Total deductions', p.totalDeductions]}
          pad={p.adjustment ? 8 : 7}
        />
      </div>
      <div className="mt-4 flex items-baseline justify-between border border-paper-ink bg-paper-tint px-2.5 py-2.5">
        <span className="font-display text-[13px] font-semibold tracking-[0.12em] text-paper-gold uppercase">Net pay</span>
        <span className="text-base font-bold tabular-nums">{peso(p.net)}</span>
      </div>
      <p className="m-0 mt-2 text-center text-[11px] tracking-[0.2em] text-paper-muted uppercase">Confidential</p>
      <Signatures signed={eSignedBy(company, eSigns)} names={[[signers.prepared, 'Prepared by', '', 'prepared'], [line.name, 'Employee signature', '', 'employee']]} />
    </Sheet>
  );
});
