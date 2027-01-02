import { Button, Field, FieldMarks, FieldRow, FormSection, SheetActions, TextInput, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent } from 'react';
import { useKeystone } from '@keystone/kit';
import { X } from 'lucide-react';
import { blankOfficer, MOST_NOTED, MOST_TO, officeOf, saveOffice, type Department, type Kind, type Office, type Officer } from './rules';

const NOTED: [kind: Kind, title: string][] = [['intern', 'Interns’ letters, noted by'], ['employee', 'Employees’ letters, noted by']];

/** A list of people with their titles, added to and taken from. `field` names each one's fields as a refusal does. */
function Officers({ list, field, name, title, add, most, onChange }: {
  list: Officer[]; field: string; name: (n: number) => string; title: (n: number) => string; add: string; most: number; onChange: (list: Officer[]) => void;
}) {
  const put = (i: number, patch: Partial<Officer>) => onChange(list.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  return (
    <>
      {list.map((o, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Field name={`${field}.${i}.name`} label={name(i + 1)} className="min-w-36 flex-1"><TextInput capitalize value={o.name} onChange={(v) => put(i, { name: v })} /></Field>
          <Field name={`${field}.${i}.title`} label={title(i + 1)} className="min-w-36 flex-1"><TextInput capitalize value={o.title} onChange={(v) => put(i, { title: v })} /></Field>
          <Button kind="quiet" className="px-2.5" aria-label={`Remove ${o.name || name(i + 1).toLowerCase()}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><X size={16} aria-hidden="true" /></Button>
        </div>
      ))}
      <Button size="sm" className="self-start" disabled={list.length >= most} onClick={() => onChange([...list, blankOfficer()])}>{add}</Button>
    </>
  );
}

/** The departments letters come from, each with who signs its interns' letters besides those who note every one (docs/adr/0106, 0107). */
function Departments({ list, onChange }: { list: Department[]; onChange: (list: Department[]) => void }) {
  const put = (i: number, patch: Partial<Department>) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="flex flex-col gap-2.5">
      <FormSection>Departments, and who else signs interns’ letters</FormSection>
      <p className="m-0 text-xs text-pretty text-ink-2">They sign with those who note interns’ letters, but never a letter they are on. Employees’ letters are signed only by those who note them. Leave the name blank where nobody else signs.</p>
      {list.map((x, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Field name={`departments.${i}.department`} label={`Department ${i + 1}`} className="min-w-32 flex-1"><TextInput capitalize value={x.department} onChange={(department) => put(i, { department })} /></Field>
          <Field name={`departments.${i}.name`} label={`Signatory ${i + 1}`} className="min-w-36 flex-1"><TextInput capitalize value={x.name} onChange={(name) => put(i, { name })} /></Field>
          <Field name={`departments.${i}.title`} label={`Signatory ${i + 1}’s title`} className="min-w-36 flex-1"><TextInput capitalize value={x.title} onChange={(title) => put(i, { title })} /></Field>
          <Button kind="quiet" className="px-2.5" aria-label={`Remove ${x.department || `department ${i + 1}`}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><X size={16} aria-hidden="true" /></Button>
        </div>
      ))}
      <Button size="sm" className="self-start" onClick={() => onChange([...list, { department: '', ...blankOfficer() }])}>Add a department</Button>
    </div>
  );
}

/** Who letters are addressed to, how they are greeted, and who notes them: interns' and employees' apart (docs/adr/0103). */
export function OfficeForm({ onDone }: { onDone: () => void }) {
  const { state, run } = useKeystone();
  const [d, setD] = useState<Office>(() => officeOf(state));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const employee = d.employee ?? { to: [blankOfficer()], greeting: '' };
  const setNoted = (kind: Kind, list: Officer[]) => setD({ ...d, noted: { ...d.noted, [kind]: list } });

  const save = (e: FormEvent) => {
    e.preventDefault();
    const r = run((s, c) => saveOffice(s, d, c));

    setError(r.ok ? null : r);

    if (r.ok) onDone();
  };

  return (
    <form className="flex flex-col gap-4" aria-label="Letter settings" onSubmit={save}>
      <FieldMarks refusal={error} describedBy={said}>
        <FormSection>Interns’ letters, addressed to</FormSection>
        <FieldRow>
          <Field name="to.name" label="Addressed to"><TextInput capitalize value={d.to.name} onChange={(name) => setD({ ...d, to: { ...d.to, name } })} /></Field>
          <Field name="to.title" label="Title"><TextInput capitalize value={d.to.title} onChange={(title) => setD({ ...d, to: { ...d.to, title } })} /></Field>
        </FieldRow>
        <Field name="greeting" label="Greeting" hint="As it opens the letter, like Dear Ma’am Ana:"><TextInput value={d.greeting} onChange={(greeting) => setD({ ...d, greeting })} /></Field>
        <FormSection>Employees’ letters, addressed to</FormSection>
        <div className="flex flex-col gap-2.5">
          <Officers
            list={employee.to} field="employee.to" name={(n) => `Addressee ${n}`} title={(n) => `Title of addressee ${n}`} add="Add an addressee" most={MOST_TO}
            onChange={(to) => setD({ ...d, employee: { ...employee, to } })}
          />
        </div>
        <Field name="employee.greeting" label="Employees’ greeting" hint="Everyone it is addressed to, like Dear Sir Ben and Ma’am Ana:">
          <TextInput value={employee.greeting} onChange={(greeting) => setD({ ...d, employee: { ...employee, greeting } })} />
        </Field>
        {NOTED.map(([kind, title]) => (
          <div key={kind} className="flex flex-col gap-2.5">
            <FormSection>{title}</FormSection>
            <Officers
              list={d.noted[kind]} field={`noted.${kind}`} name={(n) => `Name ${n}`} title={(n) => `Title ${n}`} add="Add a name" most={MOST_NOTED}
              onChange={(list) => setNoted(kind, list)}
            />
          </div>
        ))}
        <Departments list={d.departments ?? []} onChange={(departments) => setD({ ...d, departments })} />
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save settings</Button>
      </SheetActions>
    </form>
  );
}
