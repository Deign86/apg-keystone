import { Button, Field, FieldMarks, FieldRow, FormSection, SheetActions, TextInput, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent } from 'react';
import { useKeystone } from '@keystone/kit';
import { X } from 'lucide-react';
import { blankOfficer, MOST_NOTED, officeOf, saveOffice, type Kind, type Office, type Officer } from './rules';

const NOTED: [kind: Kind, title: string][] = [['intern', 'Interns’ letters, noted by'], ['employee', 'Employees’ letters, noted by']];

/** Who letters are addressed to, how they are greeted, and who notes them. */
export function OfficeForm({ onDone }: { onDone: () => void }) {
  const { state, run } = useKeystone();
  const [d, setD] = useState<Office>(() => officeOf(state));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const setNoted = (kind: Kind, list: Officer[]) => setD({ ...d, noted: { ...d.noted, [kind]: list } });

  const save = (e: FormEvent) => {
    e.preventDefault();
    const r = run((s, c) => saveOffice(s, d, c));

    setError(r.ok ? null : r);

    if (r.ok) onDone();
  };

  return (
    <form className="flex flex-col gap-3.5" aria-label="Letter settings" onSubmit={save}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow>
          <Field name="to.name" label="Addressed to"><TextInput capitalize value={d.to.name} onChange={(name) => setD({ ...d, to: { ...d.to, name } })} /></Field>
          <Field name="to.title" label="Title"><TextInput capitalize value={d.to.title} onChange={(title) => setD({ ...d, to: { ...d.to, title } })} /></Field>
        </FieldRow>
        <Field name="greeting" label="Greeting" hint="As it opens the letter, like Dear Ma’am Ana:"><TextInput value={d.greeting} onChange={(greeting) => setD({ ...d, greeting })} /></Field>
        {NOTED.map(([kind, title]) => (
          <div key={kind} className="flex flex-col gap-2.5">
            <FormSection>{title}</FormSection>
            {d.noted[kind].map((o, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <Field name={`noted.${kind}.${i}.name`} label={`Name ${i + 1}`} className="min-w-36 flex-1">
                  <TextInput capitalize value={o.name} onChange={(name) => setNoted(kind, d.noted[kind].map((x, j) => (j === i ? { ...x, name } : x)))} />
                </Field>
                <Field label={`Title ${i + 1}`} className="min-w-36 flex-1">
                  <TextInput capitalize value={o.title} onChange={(t) => setNoted(kind, d.noted[kind].map((x, j) => (j === i ? { ...x, title: t } : x)))} />
                </Field>
                <Button kind="quiet" className="px-2.5" aria-label={`Remove ${o.name || `name ${i + 1}`}`} onClick={() => setNoted(kind, d.noted[kind].filter((_, j) => j !== i))}><X size={16} aria-hidden="true" /></Button>
              </div>
            ))}
            <Button size="sm" className="self-start" disabled={d.noted[kind].length >= MOST_NOTED} onClick={() => setNoted(kind, [...d.noted[kind], blankOfficer()])}>Add a name</Button>
          </div>
        ))}
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save settings</Button>
      </SheetActions>
    </form>
  );
}
