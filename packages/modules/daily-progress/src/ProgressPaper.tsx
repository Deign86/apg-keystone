import { forwardRef } from 'react';
import { count, DASH, type Company } from '@keystone/core';
import { Letterhead, paperHeading, paperLabel, paperStripe, paperValue, Sheet } from '@keystone/kit';
import { dayLabel, type Report } from './rules';

// The progress report as it is handed in (docs/adr/0066): a day, a Monday-to-Friday week or a month, each day under
// its own heading, every intern present with what they did, its time and its status, and each task's checklist under
// it, ticked or not. The listing work comes first for each intern, with the listings and inquiries it found.

type Props = { report: Report; company: Company };

const cell = 'px-2.5 py-1.5 align-top';

export const ProgressPaper = forwardRef<HTMLElement, Props>(function ProgressPaper({ report, company }, ref) {
  const { period, days } = report;

  return (
    <Sheet ref={ref} label={`Daily progress report, ${period.label}`}>
      <Letterhead company={company} title="Daily Progress Report" no={period.label} date={count(report.tasks, 'task')} />

      {days.length === 0 && <p className="m-0 text-paper-muted">Nothing was logged for {period.label}.</p>}

      {days.map((d) => (
        <section key={d.date} className="mb-3">
          <p className={`m-0 mb-1 ${paperLabel}`}>{dayLabel(d.date)}</p>
          <table className="w-full border-collapse border border-paper-ink">
            <thead>
              <tr className={`border-b border-paper-line bg-paper-tint text-left ${paperHeading}`}>
                <th className={`${cell} w-[22%] font-semibold`}>Intern</th>
                <th className={`${cell} border-l border-paper-line font-semibold`}>Task</th>
                <th className={`${cell} w-[18%] border-l border-paper-line font-semibold`}>Time</th>
                <th className={`${cell} w-[14%] border-l border-paper-line font-semibold`}>Status</th>
              </tr>
            </thead>
            <tbody>
              {d.people.flatMap((p, i) => p.tasks.map((t, j) => (
                <tr key={t.id} className={`border-b border-paper-rule ${paperStripe(i)}`}>
                  {j === 0 && <td rowSpan={p.tasks.length} className={`${cell} ${paperValue}`}>{p.who}</td>}
                  <td className={`${cell} border-l border-paper-line`}>
                    <span className={paperValue}>{t.task}</span>
                    {(t.listings > 0 || t.inquiries > 0) && <span className="block text-[11px] font-medium">{count(t.listings, 'listing')} · {count(t.inquiries, 'inquiry', 'inquiries')}</span>}
                    {t.checklist.map((c, k) => (
                      <span key={k} className="flex items-baseline gap-1.5 text-[11px]">
                        {/* A box drawn, filled when done, so the print and the PDF show the same. */}
                        <span className={`inline-block size-[8px] shrink-0 border border-paper-ink ${c.done ? 'bg-paper-ink' : ''}`} />
                        <span className="sr-only">{c.done ? 'Done:' : 'Not done:'}</span>
                        <span className={paperValue}>{c.text}</span>
                      </span>
                    ))}
                  </td>
                  <td className={`${cell} border-l border-paper-line tabular-nums ${paperValue}`}>{t.time || DASH}</td>
                  <td className={`${cell} border-l border-paper-line`}>{t.status}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </section>
      ))}
    </Sheet>
  );
});
