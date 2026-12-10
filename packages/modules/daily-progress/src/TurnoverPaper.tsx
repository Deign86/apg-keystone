import { Fragment, forwardRef } from 'react';
import type { Company } from '@keystone/core';
import { Letterhead, paperHeading, paperStripe, paperValue, Sheet } from '@keystone/kit';
import type { TurnoverDraft } from './rules';

// The intern turnover document (docs/adr/0066): who is leaving and their role, then each job task they hand over and
// who takes it over. Words between double asterisks in a job task print in bold, as the app it came from printed them.

type Props = { turnover: TurnoverDraft; company: Company };

const cell = 'px-2.5 py-2 align-top';

/** A job task with its **bold** parts in bold. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (/^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>))}</>;
}

export const TurnoverPaper = forwardRef<HTMLElement, Props>(function TurnoverPaper({ turnover, company }, ref) {
  return (
    <Sheet ref={ref} label={`Intern turnover document, ${turnover.fullName}`}>
      <Letterhead company={company} title="Intern Turnover Document" no="" />

      <div className="mb-3 border border-paper-ink bg-paper-tint px-3 py-2 text-center">
        <p className={`m-0 text-sm ${paperValue}`}>{turnover.fullName || '—'}</p>
        <p className="m-0 text-xs font-semibold">{turnover.role}</p>
      </div>

      <table className="w-full border-collapse border border-paper-ink">
        <thead>
          <tr className={`border-b border-paper-line bg-paper-tint ${paperHeading}`}>
            <th className={`${cell} w-1/2 text-center font-semibold`}>Job tasks</th>
            <th className={`${cell} w-1/2 border-l border-paper-line text-center font-semibold`}>Turnover</th>
          </tr>
        </thead>
        <tbody>
          {turnover.rows.filter((r) => r.jobTask.trim()).map((r, i) => (
            <tr key={r.id} className={`border-b border-paper-rule ${paperStripe(i)}`}>
              <td className={`${cell} text-justify text-pretty`}><Rich text={r.jobTask} /></td>
              <td className={`${cell} border-l border-paper-line text-center align-middle ${paperValue}`}>{r.turnoverTo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
});
