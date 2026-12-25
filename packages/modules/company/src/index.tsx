import { Button, Field, FieldRow, Panel, ScreenHeader, SettingRow, TextArea, TextInput, type Refusal } from '@keystone/ui';
import { useCallback, useState, type ReactNode } from 'react';
import { companyOf, SERVICES, signatureOf } from '@keystone/core';
import { FormCard, SignatoryPicker, useDraft, useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { Building } from 'lucide-react';
import { SignaturesPanel } from './Signatures';
import { canChange, CERTIFICATE_POSITIONS, COMPANY_LINE, companyDraftOf, saveCompany, signatureSizes, signerName, TAG, type CompanyDraft, ID } from './rules';

/** What is typed and not yet saved, kept while Keystone is open: a look at another screen never loses it. */
const DRAFT = `${ID}.draft`;

/** What one kind of paper starts from, in a card of its own. */
function Section({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <Panel as="div">
      <SettingRow title={title} line={line}><div className="flex flex-col gap-4">{children}</div></SettingRow>
    </Panel>
  );
}

/** The company's details, in one form. Staff see them; only an owner changes them. */
function CompanyDetailsScreen() {
  const { state, ctx, run } = useKeystone();
  const app = useModuleApp();
  const [typed, setTyped] = useDraft<CompanyDraft | null>(DRAFT, () => null);
  // As saved, until something is typed.
  const d = typed ?? companyDraftOf(state);
  const [error, setError] = useState<Refusal | null>(null);
  const editable = canChange(ctx);
  const set = (patch: Partial<CompanyDraft>) => setTyped({ ...d, ...patch });

  const save = useCallback(() => {
    if (!editable) return;
    const r = run((s, c) => saveCompany(s, d, c));
    setError(r.ok ? null : r);

    // The form shows what was saved: single spaces, and days and years as numbers.
    if (r.ok) setTyped(null);
  }, [editable, run, d, setTyped]);

  const text = (field: Exclude<keyof CompanyDraft, 'certificates'>, label: string, hint?: string) => (
    <Field name={field} label={label} hint={hint}><TextInput readOnly={!editable} value={d[field]} onChange={(v) => set({ [field]: v })} /></Field>
  );

  // A signatory picked from the directory's employees and the names already signing, or typed under Other….
  const signatory = (field: 'preparedBy' | 'checkedBy' | 'approvedBy' | 'signatory', label: string, hint?: string) => (editable
    ? <SignatoryPicker label={label} hint={hint} value={d[field]} onChange={(v) => set({ [field]: v })} />
    : text(field, label, hint));

  // Each box is as wide as what it holds: a paragraph as it prints, a number of days three digits.
  const paragraph = (field: Exclude<keyof CompanyDraft, 'certificates'>, label: string, hint: string, rows: number) => (
    <Field label={label} hint={hint} className="max-w-[540px]"><TextArea readOnly={!editable} rows={rows} value={d[field]} onChange={(v) => set({ [field]: v })} /></Field>
  );

  const figure = (field: 'dueInDays' | 'idValidYears', label: string, hint: string) => (
    <Field name={field} label={label} hint={hint}><TextInput className="max-w-20" readOnly={!editable} value={d[field]} onChange={(v) => set({ [field]: v })} /></Field>
  );

  return (
    <>
      <ScreenHeader title="Company Details" line={COMPANY_LINE} />
      <FormCard
        panels
        holds={typed ? { label: 'The company details', find: companyOf } : undefined}
        title="Company details"
        onSubmit={save}
        error={error}
        actions={editable
          ? <Button kind="primary" type="submit">Save company details</Button>
          : <p className="m-0 text-xs text-ink-2">Only the CEO changes these.</p>}
      >
        <Section title="Check vouchers" line="Who signs each new voucher.">
          <FieldRow min={180}>
            {signatory('preparedBy', 'Prepared by', 'When nobody is signed in. Signed in, it is the person preparing it.')}
            {signatory('checkedBy', 'Audited by')}
            {signatory('approvedBy', 'Approved by')}
          </FieldRow>
        </Section>
        <Section title="Billing statements" line="What each new statement tells the client.">
          {paragraph('paymentInstructions', 'Payment instructions', 'Where clients pay and send proof of payment.', 6)}
          {paragraph('billingTerms', 'Penalty', 'The late-payment penalty each new statement prints under its payment instructions.', 2)}
          {figure('dueInDays', 'Days to pay', 'Blank: each new statement needs its due date typed.')}
        </Section>
        <Section title="Employee IDs" line="What each new ID starts from.">
          <div className="max-w-64">{signatory('signatory', 'Signatory', 'Signs statements and IDs.')}</div>
          {figure('idValidYears', 'Years an ID is valid', 'Blank: each new ID needs its end date typed.')}
        </Section>
        {/* Certify asks for them where the interns' apps are part of this Keystone (docs/adr/0088). */}
        {app.has('certify') && (
          <Section title="Interns’ certificates" line="Who signs them. Each prints with the signature kept below for that name. Left blank, Certify uses its own.">
            {d.certificates.map((c, i) => {
              const change = (patch: Partial<typeof c>) => set({ certificates: d.certificates.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
              const position = CERTIFICATE_POSITIONS[i].title;

              return (
                <FieldRow key={c.key} min={180}>
                  <Field label={position} hint={!c.name.trim() ? 'As it prints: Ms. Ana Cruz.' : signatureOf(companyOf(state), signerName(c.name)) ? 'Their signature is kept.' : 'No signature kept, so they sign by hand.'}>
                    <TextInput readOnly={!editable} value={c.name} onChange={(name) => change({ name })} />
                  </Field>
                  <Field label={`${position}: title`}><TextInput readOnly={!editable} value={c.title} onChange={(title) => change({ title })} /></Field>
                </FieldRow>
              );
            })}
          </Section>
        )}
      </FormCard>
      <SignaturesPanel editable={editable} />
    </>
  );
}

export const companyModule: ModuleDef = {
  id: ID,
  title: 'Company Details',
  blurb: 'Signatories, payment instructions and terms.',
  order: 91,
  settings: 'company',
  icon: Building,
  logTags: { [TAG]: 'Company Details' },
  provides: { [SERVICES.signatureSizes]: signatureSizes },
  Screen: CompanyDetailsScreen,
};
