import { Button, Field, FieldGroup, FieldRow, ScreenHeader, TextArea, TextInput, type Refusal } from '@keystone/ui';
import { useCallback, useState } from 'react';
import { companyOf, SERVICES } from '@keystone/core';
import { FormCard, SignatoryPicker, useDraft, useKeystone, type ModuleDef } from '@keystone/kit';
import { Building } from 'lucide-react';
import { SignaturesPanel } from './Signatures';
import { canChange, COMPANY_LINE, companyDraftOf, saveCompany, signatureSizes, TAG, type CompanyDraft, ID } from './rules';

/** What is typed and not yet saved, kept while Keystone is open: a look at another screen never loses it. */
const DRAFT = `${ID}.draft`;

/** The company's details, in one form. Staff see them; only an owner changes them. */
function CompanyDetailsScreen() {
  const { state, ctx, run } = useKeystone();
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

  const text = (field: keyof CompanyDraft, label: string, hint?: string) => (
    <Field name={field} label={label} hint={hint}><TextInput readOnly={!editable} value={d[field]} onChange={(v) => set({ [field]: v })} /></Field>
  );

  // A signatory picked from the directory's employees and the names already signing, or typed under Other….
  const signatory = (field: 'preparedBy' | 'checkedBy' | 'approvedBy' | 'signatory', label: string, hint?: string) => (editable
    ? <SignatoryPicker label={label} hint={hint} value={d[field]} onChange={(v) => set({ [field]: v })} />
    : text(field, label, hint));

  const paragraph = (field: keyof CompanyDraft, label: string, hint?: string, rows = 4) => (
    <Field label={label} hint={hint}><TextArea readOnly={!editable} rows={rows} value={d[field]} onChange={(v) => set({ [field]: v })} /></Field>
  );

  return (
    <>
      <ScreenHeader eyebrow="Settings" title="Company Details" line={COMPANY_LINE} />
      <div className="max-w-[900px]">
      <FormCard
        holds={typed ? { label: 'The company details', find: companyOf } : undefined}
        eyebrow="Kept with APG's records"
        title="Company details"
        onSubmit={save}
        error={error}
        actions={editable
          ? <Button kind="primary" type="submit">Save company details</Button>
          : <p className="m-0 text-xs text-ink-2">Only the CEO changes these.</p>}
      >
        <FieldGroup legend="Check vouchers">
          <FieldRow min={140}>
            {signatory('preparedBy', 'Prepared by', 'When nobody is signed in. Signed in, it is the person preparing it.')}
            {signatory('checkedBy', 'Audited by')}
            {signatory('approvedBy', 'Approved by')}
          </FieldRow>
        </FieldGroup>
        <FieldGroup legend="Billing statements">
          {paragraph('paymentInstructions', 'Payment instructions', 'Where clients pay and send proof of payment.')}
          {paragraph('billingTerms', 'Penalty', 'The late-payment penalty each new statement prints under its payment instructions.', 2)}
          <FieldRow>
            {text('dueInDays', 'Days to pay', 'Blank: each new statement needs its due date typed.')}
          </FieldRow>
        </FieldGroup>
        <FieldGroup legend="Employee IDs">
          <FieldRow min={200}>
            {signatory('signatory', 'Signatory', 'Signs statements and IDs.')}
            {text('idValidYears', 'Years an ID is valid', 'Blank: each new ID needs its end date typed.')}
          </FieldRow>
        </FieldGroup>
      </FormCard>
      <SignaturesPanel editable={editable} />
      </div>
    </>
  );
}

export const companyModule: ModuleDef = {
  id: ID,
  title: 'Company Details',
  blurb: 'What each new voucher, statement and ID starts from: signatories, payment instructions and terms.',
  // Last under Settings, after Bank Accounts.
  order: 92,
  section: 'settings',
  icon: Building,
  logTags: { [TAG]: 'Company Details' },
  provides: { [SERVICES.signatureSizes]: signatureSizes },
  Screen: CompanyDetailsScreen,
};
