import { forwardRef } from 'react';
import { count, type Company } from '@keystone/core';
import { Letterhead, Meta, paperHeading, paperStripe, paperValue, Sheet, Signatures } from '@keystone/kit';
import { fullDate, type SchoolReport } from './rules';

// The weekly school report an intern hands their school (docs/adr/0066): their name and the period, then each
// weekday's activities, or the week in one paragraph, and the lines the intern and their supervisor sign.

type Props = { report: SchoolReport; company: Company; weekly: boolean };

const cell = 'px-2.5 py-1.5 align-top';

export const SchoolReportPaper = forwardRef<HTMLElement, Props>(function SchoolReportPaper({ report, company, weekly }, ref) {
  return (
    <Sheet ref={ref} label={`Weekly school report, ${report.who}`}>
      <Letterhead company={company} title="Weekly Internship Accomplishment Report" no={report.period} />

      <Meta rows={[
        ['Intern', report.who || '—', true, 'who'],
        ['Period covered', report.period || '—', false, 'period'],
        ['Listings', count(report.listings, 'listing'), false],
        ['Inquiries', count(report.inquiries, 'inquiry', 'inquiries'), false],
      ]} />

      <table className="w-full border-collapse border border-paper-ink">
        <thead>
          <tr className={`border-b border-paper-line bg-paper-tint text-left ${paperHeading}`}>
            {weekly
              ? <><th className={`${cell} w-[26%] font-semibold`}>Week</th><th className={`${cell} border-l border-paper-line font-semibold`}>Weekly accomplishment summary</th></>
              : <><th className={`${cell} w-[20%] font-semibold`}>Date</th><th className={`${cell} w-[14%] border-l border-paper-line font-semibold`}>Day</th><th className={`${cell} border-l border-paper-line font-semibold`}>Activities</th></>}
          </tr>
        </thead>
        <tbody>
          {weekly
            ? (
              <tr className="border-b border-paper-rule">
                <td className={`${cell} font-semibold`}>{report.period}</td>
                <td className={`${cell} border-l border-paper-line whitespace-pre-line text-pretty ${paperValue}`}>{report.summary.trim() || 'No recorded activities for the selected period.'}</td>
              </tr>
            )
            : report.days.map((d, i) => (
              <tr key={d.date} className={`border-b border-paper-rule ${paperStripe(i)}`}>
                <td className={`${cell} font-semibold tabular-nums`}>{fullDate(d.date)}</td>
                <td className={`${cell} border-l border-paper-line`}>{d.day}</td>
                <td className={`${cell} border-l border-paper-line whitespace-pre-line text-pretty ${paperValue}`}>{d.text.trim() || 'No recorded activities.'}</td>
              </tr>
            ))}
        </tbody>
      </table>

      <Signatures names={[[report.who, 'Prepared by (student intern)', '', 'who'], ['', 'Immediate supervisor · Noted and verified by']]} />
    </Sheet>
  );
});
