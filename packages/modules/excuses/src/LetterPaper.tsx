import { forwardRef, useLayoutEffect, useRef } from 'react';
import { signatureOf, type CompanyDetails } from '@keystone/core';
import { FullPage, SignatureImage, usePaperPart } from '@keystone/kit';
import letterhead from './letterhead.jpg';
import { addressedTo, isGroup, letterDate, openingOf, paragraphsOf, printsSignature, signatoriesOf, wordsOf, type Letter, type Office } from './rules';

/** The letter's type, 11pt, in CSS px, and the least it shrinks to. */
const TYPE = 14.667;
const LEAST = 0.8;

const BLANK = 'text-paper-muted italic';

/** A signature over a name, at the left margin as the letter's text is, in the room above it. */
function Signed({ src, who }: { src: string | undefined; who: string }) {
  return <div className="relative h-[2.4lh] w-36">{src && <span className="absolute inset-x-0 bottom-0"><SignatureImage src={src} who={who} /></span>}</div>;
}

/**
 * The Notice of Absence on the company's letterhead: one whole A4 page, 11pt Times on 15.75pt lines, as HR issues it. A
 * group signs in two columns. A long letter shrinks a step at a time until it ends above the footer.
 */
export const LetterPaper = forwardRef<HTMLElement, { letter: Letter; office: Office; company: Pick<CompanyDetails, 'signatures'> }>(function LetterPaper({ letter: l, office, company }, ref) {
  const mark = usePaperPart();
  const text = useRef<HTMLDivElement>(null);
  const words = wordsOf(l);
  const { asks, when, reason } = openingOf(l);
  const noted = signatoriesOf(l, office);
  const { to, greeting } = addressedTo(l, office);
  const columns = isGroup(l) ? 'grid grid-cols-2 gap-x-8' : '';

  useLayoutEffect(() => {
    const el = text.current;

    if (!el) return;

    for (let fit = 1; fit >= LEAST; fit -= 0.02) {
      el.style.fontSize = `${TYPE * fit}px`;

      if (el.scrollHeight <= el.clientHeight + 1) break;
    }
  });

  return (
    <FullPage ref={ref} label={`Excuse letter ${l.no}`} letterhead={letterhead}>
      <div className="h-full px-[61px] pt-[146px] pb-[68px] text-black" style={{ fontFamily: '"Times New Roman", Times, Poppins, serif' }}>
        <div ref={text} className="h-full overflow-hidden leading-[1.432]">
          <div className="mb-[1lh] flex justify-between gap-6 font-bold">
            <span>{letterDate(l.date)}</span>
            <span className="font-normal tabular-nums">{l.no}</span>
          </div>
          <p className="m-0 mb-[1lh] font-bold">
            {/* One is named as the company's own letters do, the company between name and title; more are listed over it. */}
            {to.length > 1
              ? <>{to.map((o, i) => <span key={i} className="block">{o.name}, {o.title}</span>)}Alpha Premier Group of Companies</>
              : <>{to[0]?.name || <span className={BLANK}>[who letters go to]</span>}<br />Alpha Premier Group of Companies<br />{to[0]?.title}</>}
          </p>
          <p className="m-0 mb-[2lh] font-bold">Subject: Notice of Absence</p>
          <p className="m-0 mb-[1lh]">{greeting || <span className={BLANK}>[greeting]</span>}</p>
          {l.body === undefined ? <>
          <p className="m-0 mb-[1lh] text-justify">
            {asks}
            <span {...mark('when')} className={when ? '' : BLANK}>{when || '[the days] '}</span>
            <span {...mark('reason')} className={reason ? '' : BLANK}>{reason || '[the reason].'}</span>
          </p>
          <p className="m-0 mb-[1lh] text-justify">{words.sorry}</p>
          <p className="m-0 mb-[2lh]">{words.thanks}</p>
          </> : (
            <div {...mark('body')} className="mb-[2lh] flex flex-col gap-[1lh]">
              {l.body ? paragraphsOf(l.body).map((p, i) => <p key={i} className="m-0 text-justify [overflow-wrap:anywhere] whitespace-pre-line">{p}</p>) : <p className={`m-0 ${BLANK}`}>[the letter]</p>}
            </div>
          )}
          <p className="m-0">{words.closing}</p>
          <div {...mark('signature')} className={columns}>
            {l.people.map((p, i) => (
              <div key={i} {...mark(i ? `other-${i}` : 'name')}>
                <Signed src={i || l.signing === 'draw' ? p.signature : l.signing === 'kept' ? signatureOf(company, p.name) : undefined} who={p.name} />
                <p className={`m-0 ${p.name ? '' : BLANK}`}>{p.name || '[name]'}</p>
                {l.kind === 'employee' && <p {...mark(i ? `other-${i}` : 'position')} className={`m-0 ${p.position ? '' : BLANK}`}>{p.position || '[position]'}</p>}
              </div>
            ))}
          </div>
          {noted.length > 0 && <p className="m-0 mt-[1lh]">Noted by:</p>}
          <div className={columns}>
            {noted.map((n, i) => (
              <div key={i}>
                <Signed src={printsSignature(l, n.name) ? signatureOf(company, n.name) : undefined} who={n.name} />
                <p className="m-0">{n.name}<br />{n.title}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </FullPage>
  );
});
