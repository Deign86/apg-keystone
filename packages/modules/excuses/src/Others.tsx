import { Button, Field, Sheet, SheetActions, TextInput } from '@keystone/ui';
import { useState } from 'react';
import { Fills, SignaturePad } from '@keystone/kit';
import { Check, X } from 'lucide-react';
import { blankOther, MOST_PEOPLE, type LetterDraft } from './rules';

type Other = LetterDraft['others'][number];

/** The others on a group's letter: each one's name and signature, drawn here, the device passed around. */
export function Others({ draft, suggestions, onChange }: { draft: LetterDraft; suggestions?: string[]; onChange: (others: Other[]) => void }) {
  const { others } = draft;
  const [signing, setSigning] = useState<number | null>(null);
  const [drawn, setDrawn] = useState('');
  const put = (i: number, patch: Partial<Other>) => onChange(others.map((o, x) => (x === i ? { ...o, ...patch } : o)));
  const person = signing === null ? undefined : others[signing];

  const save = () => {
    if (signing !== null) put(signing, { signature: drawn });
    setSigning(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Others on this letter" className="m-0 flex list-none flex-col gap-3 p-0">
        {others.map((o, i) => (
          <li key={i} className="flex flex-wrap items-end gap-2">
            <Fills part={`other-${i + 1}`}>
              <Field name={`others.${i}.name`} label={`Person ${i + 2}`} className="min-w-36 flex-1">
                <TextInput capitalize placeholder="Full name" suggestions={suggestions} value={o.name} onChange={(name) => put(i, { name })} />
              </Field>
              {draft.kind === 'employee' && (
                <Field name={`others.${i}.position`} label={`Position of person ${i + 2}`} className="min-w-36 flex-1">
                  <TextInput capitalize value={o.position} onChange={(position) => put(i, { position })} />
                </Field>
              )}
            </Fills>
            {draft.signing !== 'hand' && (
              <Button className="min-w-24" aria-label={`${o.signature ? 'Signed' : 'Sign'}: ${o.name || `person ${i + 2}`}`} onClick={() => { setDrawn(o.signature); setSigning(i); }}>
                {o.signature ? <><Check size={14} aria-hidden="true" className="text-good" />Signed</> : 'Sign…'}
              </Button>
            )}
            <Button kind="quiet" className="px-2.5" aria-label={`Remove ${o.name || `person ${i + 2}`}`} onClick={() => onChange(others.filter((_, x) => x !== i))}><X size={16} aria-hidden="true" /></Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" disabled={others.length >= MOST_PEOPLE - 1} onClick={() => onChange([...others, blankOther()])}>Add a person</Button>
        <span className="text-xs text-ink-2">{others.length + 1} of at most {MOST_PEOPLE} people. Anyone with an account, by the name on it, sees the letter on theirs.</span>
      </div>
      <Sheet open={!!person} onOpenChange={(o) => !o && setSigning(null)} title={`Signature of ${person?.name || 'this person'}`} description="Hand them this device so they sign for themselves.">
        {person && (
          <div className="flex flex-col gap-3">
            <SignaturePad start={person.signature} onSign={setDrawn} />
            <SheetActions>
              <Button onClick={() => setSigning(null)}>Cancel</Button>
              <Button kind="primary" disabled={!drawn} onClick={save}>Save signature</Button>
            </SheetActions>
          </div>
        )}
      </Sheet>
    </div>
  );
}
