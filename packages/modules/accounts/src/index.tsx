import { Button, Checkbox, cn, EmptyState, Field, FieldMarks, FilterBar, FilterChips, Tip, initialsOf, Panel, Register, ScreenHeader, SelectInput, Sheet, SheetActions, TextInput, useConfirm, type Column, type Refusal } from '@keystone/ui';
import { CANNOT_KEEP_GRANT, DASH, editsRoles, fieldsOf, MIN_PASSWORD, NO_SUCH_ROLE, roleLabel, sentenceOf, SERVICES, type Accounts, type InternsKnown, type MemberAccount, type MemberGrant, type MemberRole, type Roles, type WorksAs } from '@keystone/core';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useKeystone, useModuleApp, type ModuleDef, type Registry } from '@keystone/kit';
import { Users } from 'lucide-react';
import {
  accountMade, accountRemoved, EVERYONE, filterOf, accountsLine, cardChanged, cardOptions, checkAccount, checkCardChange, checkRoleChange, finishedNote, finishedOn, finishedReminder, grantAction, grantQuestion, grantRefusal, grantSet, grantTitle, hasGrant, checkRemoval, CLOUD_ONLY, departmentChoices, departmentsRefusal, departmentsSet, departmentsText, makesAccounts,
  membersInOrder, newAccountDraft, NO_SIGN_IN, removalQuestion, removeRefusal, roleChanged, roleFilters, roleOpens, roleOptions, roleRefusal, TAG, ID, WORKS_AS, worksAsAction, worksAsNote, worksAsQuestion, worksAsRefusal, worksAsSet, worksAsTitle,
} from './rules';

/** What a role can be said to open: every screen but the one that only frames others' pages (Settings, docs/adr/0081). */
const screensOf = (registry: Registry) => registry.modules.filter((m) => !m.collectsSettings);

/**
 * The CEO's form for a new account: name, email, the password they first sign in with and, where this Keystone names
 * roles besides staff (docs/adr/0072), the role they start with.
 */
function AccountForm({ accounts, roles, members, known, onDone, onCancel }: {
  accounts: Accounts; roles: MemberRole[]; members: MemberAccount[]; known: InternsKnown | null; onDone: (made: MemberAccount) => void; onCancel: () => void;
}) {
  const { ctx, run, registry } = useKeystone();
  const [d, setD] = useState(() => newAccountDraft(roles));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const [busy, setBusy] = useState(false);

  const cards = known?.cards.length ? cardOptions(known, members, ctx) : [];

  // An intern's card gives their name too, unless one was typed.
  const pickCard = (internId: string) => {
    const nameOn = (id: string) => known?.cards.find((c) => c.id === id)?.name ?? '';
    const typed = d.name && d.name !== nameOn(d.internId ?? '');

    setD({ ...d, internId, name: typed ? d.name : nameOn(internId) });
  };

  const make = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const made = await accounts.create(checkAccount(d, members, ctx, roles));

      run((s, c) => accountMade(s, made, c, roles));
      onDone(made);
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" aria-label="New account" onSubmit={(e) => void make(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        {cards.length > 0 && (
          <Field name="internId" label="ID card" hint="For an intern. Keystone then reminds you when they finish.">
            <SelectInput label="ID card" value={d.internId ?? ''} onChange={pickCard} options={cards} />
          </Field>
        )}
        <Field name="name" label="Name" hint="As Keystone shows them: who asked for funds, who is signed in.">
          <TextInput capitalize autoFocus autoComplete="off" value={d.name} onChange={(name) => setD({ ...d, name })} />
        </Field>
        <Field name="email" label="Email" hint="They sign in with it.">
          <TextInput type="email" autoComplete="off" value={d.email} onChange={(email) => setD({ ...d, email })} />
        </Field>
        <Field name="password" label="Password" hint={`At least ${MIN_PASSWORD} characters. Give it to them yourself; Keystone does not send it.`}>
          <TextInput type="password" autoComplete="new-password" value={d.password} onChange={(password) => setD({ ...d, password })} />
        </Field>
        {roles.length > 0 && (
          <Field name="role" label="Role" hint={roleOpens(d.role, roles, screensOf(registry), registry.grants, registry.connectors)}>
            <SelectInput label="Role" value={d.role} onChange={(role) => setD({ ...d, role })} options={roleOptions(roles)} />
          </Field>
        )}
      </FieldMarks>
      <SheetActions>
        {error
          ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
          : <span className="mr-auto text-xs text-ink-2">{roles.length > 0 ? 'You can change their role later.' : 'A staff account.'}</span>}
        <Button onClick={onCancel}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Making account…' : 'Make account'}</Button>
      </SheetActions>
    </form>
  );
}

/** The CEO giving a member another role (docs/adr/0072): staff, or one this Keystone names. */
function RoleForm({ accounts, roles, member, onDone, onCancel }: {
  accounts: Accounts; roles: MemberRole[]; member: MemberAccount; onDone: (changed: MemberAccount) => void; onCancel: () => void;
}) {
  const { ctx, run, registry } = useKeystone();
  const [role, setRole] = useState(member.role);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const [busy, setBusy] = useState(false);

  const change = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      if (!accounts.setRole) throw new Error(NO_SUCH_ROLE);
      await accounts.setRole(member.uid, checkRoleChange(member, role, roles, ctx));
      const changed = run((s, c) => roleChanged(s, member, role, roles, c));

      if (changed.ok) onDone(changed.record);
      else setBusy(false);
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" aria-label="Change role" onSubmit={(e) => void change(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field name="role" label="Role" hint={roleOpens(role, roles, screensOf(registry), registry.grants, registry.connectors)}>
          <SelectInput label="Role" value={role} onChange={setRole} options={roleOptions(roles)} />
        </Field>
      </FieldMarks>
      <SheetActions>
        {error
          ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
          : <span className="mr-auto text-xs text-ink-2">Now: {roleLabel(member, roles)}.</span>}
        <Button onClick={onCancel}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Changing…' : 'Change role'}</Button>
      </SheetActions>
    </form>
  );
}

/** The CEO saying which intern an account is for (docs/adr/0083), so finishing the internship reminds them of it. */
function CardForm({ accounts, member, members, known, onDone, onCancel }: {
  accounts: Accounts; member: MemberAccount; members: MemberAccount[]; known: InternsKnown; onDone: (changed: MemberAccount) => void; onCancel: () => void;
}) {
  const { ctx, run } = useKeystone();
  const [card, setCard] = useState(member.internId ?? '');
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const internId = checkCardChange(member, card, members, ctx);

      if (!accounts.linkIntern) throw new Error(CANNOT_KEEP_GRANT);
      await accounts.linkIntern(member.uid, internId);
      const changed = run((s, c) => cardChanged(s, member, internId, c));

      if (changed.ok) onDone(changed.record);
      else setBusy(false);
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" aria-label="ID card" onSubmit={(e) => void save(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field name="internId" label="ID card" hint="The interns whose card no other account is for.">
          <SelectInput label="ID card" value={card} onChange={setCard} options={cardOptions(known, members, ctx, member)} />
        </Field>
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>}
        <Button onClick={onCancel}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={busy || card === (member.internId ?? '')}>{busy ? 'Saving…' : 'Save'}</Button>
      </SheetActions>
    </form>
  );
}

/** The CEO or IT saying which departments a member is in (docs/adr/0108). */
function DepartmentsForm({ accounts, roles, member, departments, onDone, onCancel }: {
  accounts: Accounts; roles: MemberRole[]; member: MemberAccount; departments: string[]; onDone: (changed: MemberAccount) => void; onCancel: () => void;
}) {
  const { ctx, run } = useKeystone();
  const [picked, setPicked] = useState(member.departments ?? []);
  const choices = departmentChoices(member, departments);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const refusal = departmentsRefusal(member, ctx, roles);

      if (refusal || !accounts.setDepartments) throw new Error(refusal ?? CANNOT_KEEP_GRANT);
      await accounts.setDepartments(member.uid, picked);
      const changed = run((s, c) => departmentsSet(s, member, picked, c, roles));

      if (changed.ok) onDone(changed.record);
      else setBusy(false);
    } catch (err) {
      setError(sentenceOf(err));
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" aria-label="Departments" onSubmit={(e) => void save(e)}>
      <div role="group" aria-label="Departments" className="flex flex-col items-start gap-2.5">
        {choices.map((d) => <Checkbox key={d} checked={picked.includes(d)} onChange={(on) => setPicked(choices.filter((x) => (x === d ? on : picked.includes(x))))}>{d}</Checkbox>)}
      </div>
      <p className="m-0 text-xs text-pretty text-ink-2">Their new excuse letters start in it. In more than one, they pick which.</p>
      <SheetActions>
        {error && <p role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error}</p>}
        <Button onClick={onCancel}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
      </SheetActions>
    </form>
  );
}

/** Who can open the records in the cloud; for the CEO, making and removing staff accounts. */
function Members({ accounts, desk, departments }: { accounts: Accounts; desk?: Roles; departments: string[] }) {
  const { ctx, run, notify, registry } = useKeystone();
  // The member whose department is being picked, while the form for it is open.
  const [departmentOf, setDepartmentOf] = useState<MemberAccount | null>(null);
  // What the CEO may give a staff member: the installed connectors' and screens' (Registry.grants). None installed: none offered.
  const grants = registry.grants;
  // The roles this Keystone names besides staff (Registry.roles, docs/adr/0072). None named: no role is picked or changed.
  // Read again with the accounts, so one made or ticked since Keystone opened is here too (docs/adr/0095).
  const [roles, setRoles] = useState(registry.roles);
  const confirm = useConfirm();
  const [members, setMembers] = useState<MemberAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  // The member whose role the CEO is changing, while the form for it is open.
  const [roleOf, setRoleOf] = useState<MemberAccount | null>(null);
  // Interns' ID cards and who has finished (docs/adr/0083), for the CEO; null until read, and where they cannot be.
  const [known, setKnown] = useState<InternsKnown | null>(null);
  // The member whose ID card the CEO is picking, while the form for it is open.
  const [cardOf, setCardOf] = useState<MemberAccount | null>(null);
  const [role, setRole] = useState(EVERYONE);
  const owner = makesAccounts(ctx);

  const read = useCallback(async () => {
    try {
      const [who, named] = await Promise.all([accounts.list(), desk?.list()]);

      setMembers(who);

      if (named) setRoles(named);
      setError(null);
    } catch (e) {
      setError(sentenceOf(e));
    }
  }, [accounts, desk]);

  useEffect(() => { void read(); }, [read]);

  // A help beside the register, never in its way: without it, the accounts are kept as they always were.
  useEffect(() => {
    if (owner) accounts.interns?.().then(setKnown, () => {});
  }, [accounts, owner]);

  const inOrder = membersInOrder(members ?? []);
  const filters = roleFilters(inOrder, roles);
  // The last one with a role gone, its filter goes too, and everyone shows again.
  const shown = filters.some((f) => f.value === role) ? role : EVERYONE;
  const reminder = finishedReminder(members ?? [], known, ctx);

  const remove = async (m: MemberAccount) => {
    try {
      checkRemoval(m, ctx);
      await accounts.remove(m.uid);
      run((s, c) => accountRemoved(s, m, c));
      setMembers((ms) => ms && ms.filter((x) => x.uid !== m.uid));
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }
  };

  const setGrant = async (m: MemberAccount, g: MemberGrant, on: boolean) => {
    try {
      const refusal = grantRefusal(m, g, ctx, roles);

      if (refusal || !accounts.setGrant) throw new Error(refusal ?? CANNOT_KEEP_GRANT);
      await accounts.setGrant(m.uid, g.field, on);
      const changed = run((s, c) => grantSet(s, m, g, on, c));

      if (changed.ok) setMembers((ms) => ms && ms.map((x) => (x.uid === m.uid ? changed.record : x)));
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }
  };

  /** After a role or an ID card changed: either may say whether they are an employee (docs/adr/0103), so they are read again. */
  const changed = (next: MemberAccount) => {
    setMembers((ms) => ms && ms.map((x) => (x.uid === next.uid ? next : x)));

    if (accounts.setWorksAs) void read();
  };

  const setWorksAs = async (m: MemberAccount, to: WorksAs) => {
    try {
      const refusal = worksAsRefusal(m, ctx, roles);

      if (refusal || !accounts.setWorksAs) throw new Error(refusal ?? CANNOT_KEEP_GRANT);
      await accounts.setWorksAs(m.uid, to);
      const changed = run((s, c) => worksAsSet(s, m, to, c, roles));

      if (changed.ok) setMembers((ms) => ms && ms.map((x) => (x.uid === m.uid ? changed.record : x)));
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }
  };

  // Offered to the CEO and IT, on their own row too, unlike everything else in the menu (docs/adr/0103).
  const worksAsItems = (m: MemberAccount) => (!accounts.setWorksAs || worksAsRefusal(m, ctx, roles) ? [] : WORKS_AS.filter((to) => to !== m.worksAs).map((to) => ({
    label: `${worksAsAction(to)}…`,
    onSelect: () => confirm({ title: worksAsTitle(m, to), body: worksAsQuestion(m, to), confirm: worksAsAction(to), onConfirm: () => void setWorksAs(m, to) }),
  })));

  // Offered to the same people, once the company has a department to pick (docs/adr/0108).
  const departmentItems = (m: MemberAccount) => (!accounts.setDepartments || !(departments.length || m.departments) || departmentsRefusal(m, ctx, roles) ? [] : [{
    label: 'Departments…', onSelect: () => setDepartmentOf(m),
  }]);

  const columns: Column<MemberAccount>[] = [
    {
      key: 'name', header: 'Person',
      // The person in one cell, so on a phone the row is still who it is, then their role.
      cell: (m) => (
        <span className="flex min-w-0 items-center gap-3 py-1">
          <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold', m.uid === ctx.who?.uid ? 'text-gold-bright' : 'text-ink-2')}>{initialsOf(m.name)}</span>
          <span className="min-w-0 flex-1">
            <Tip text={m.name} says="cut"><span className="block truncate font-semibold text-ink">{m.name}{m.uid === ctx.who?.uid && <span className="font-normal text-ink-2"> (you)</span>}</span></Tip>{' '}
            {m.email ? <Tip text={m.email} says="cut"><span className="block truncate text-xs text-ink-2">{m.email}</span></Tip> : <span className="block text-xs text-ink-3">{DASH}</span>}
          </span>
        </span>
      ),
    },
    {
      key: 'role', header: 'Role', width: 200, stack: 'status',
      cell: (m) => {
        const on = owner ? finishedOn(m, known, ctx) : null;

        const works = accounts.setWorksAs ? worksAsNote(m, ctx, roles) : null;

        return <>{roleLabel(m, roles)}{works && <> <span className="block text-xs text-ink-2">{works}</span></>}{m.departments && <> <span className="block text-xs text-ink-2">{departmentsText(m.departments)}</span></>}{on && <span className="block text-xs text-warn">{finishedNote(on)}</span>}</>;
      },
    },
  ];

  return (
    <>
      <ScreenHeader
        title="User Accounts"
        line={accountsLine(members, ctx, accounts.setWorksAs ? roles : [])}
        actions={owner && <Button kind="primary" disabled={!members} onClick={() => setMaking(true)}>Make account</Button>}
      />
      {reminder && (
        <Panel className="mb-4">
          <p role="status" className="m-0 text-[13px] text-pretty text-ink-2">
            <strong className="mb-0.5 block text-sm font-semibold text-ink">{reminder.title}</strong>
            {reminder.body}
          </p>
        </Panel>
      )}
      {filters.length > 0 && <FilterBar chips={<FilterChips label="Role" value={shown} onChange={setRole} options={filters} />} />}
      <Panel>
        {error && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p role="alert" className="m-0 text-[13px] text-pretty text-bad">{error}</p>
            <Button size="sm" onClick={() => void read()}>Try again</Button>
          </div>
        )}
        <Register
          label="User accounts"
          columns={columns}
          rows={shown === EVERYONE ? inOrder : inOrder.filter((m) => filterOf(m, roles) === shown)}
          rowKey={(m) => m.uid}
          rowLabel={(m) => m.name}
          // The CEO removes staff accounts from a row's menu; owners' have none, and their own account only whether they are an employee and their departments.
          actions={owner || (accounts.setWorksAs && editsRoles(ctx.who, roles)) ? (m) => [...worksAsItems(m), ...departmentItems(m), ...(removeRefusal(m, ctx) ? [] : [...(accounts.setRole && roles.length > 0 && !roleRefusal(m, ctx) ? [{
            label: 'Change role…', onSelect: () => setRoleOf(m),
          }] : []), ...(accounts.linkIntern && known && (known.cards.length > 0 || m.internId) ? [{
            label: 'ID card…', onSelect: () => setCardOf(m),
          }] : []), ...grants.flatMap((g) => (accounts.setGrant && !grantRefusal(m, g, ctx, roles) ? [{
            label: `${grantAction(m, g)}…`,
            onSelect: () => confirm({
              title: grantTitle(m, g), body: grantQuestion(m, g), confirm: grantAction(m, g),
              onConfirm: () => void setGrant(m, g, !hasGrant(m, g)),
            }),
          }] : [])), {
            label: 'Remove…', danger: true,
            onSelect: () => confirm({
              title: `Remove ${m.name}?`, body: removalQuestion(m), confirm: 'Remove account', danger: true, onConfirm: () => void remove(m),
            }),
          }])] : undefined}
          empty={<EmptyState text={members ? 'No accounts yet.' : 'Reading the accounts…'} />}
        />
      </Panel>
      <Sheet
        open={making}
        onOpenChange={(o) => !o && setMaking(false)}
        title="Make account"
        description={`A staff account opens APG's records, files requests for funds and reads everyone's. Only the CEO decides them.${roles.length > 0 ? ' Any other role opens only its own screens and systems.' : ''}`}
      >
        {making && members && (
          <AccountForm
            accounts={accounts}
            roles={roles}
            members={members}
            known={known}
            onCancel={() => setMaking(false)}
            onDone={(made) => { setMembers([...members, made]); setMaking(false); }}
          />
        )}
      </Sheet>
      <Sheet
        open={roleOf !== null}
        onOpenChange={(o) => !o && setRoleOf(null)}
        title={roleOf ? `Change ${roleOf.name}'s role` : 'Change role'}
        description="The role decides which screens they open. They see the change the next time they open Keystone."
      >
        {roleOf && (
          <RoleForm
            accounts={accounts}
            roles={roles}
            member={roleOf}
            onCancel={() => setRoleOf(null)}
            onDone={(next) => { changed(next); setRoleOf(null); }}
          />
        )}
      </Sheet>
      <Sheet
        open={departmentOf !== null}
        onOpenChange={(o) => !o && setDepartmentOf(null)}
        title={departmentOf ? `${departmentOf.name}'s departments` : 'Departments'}
        description="The departments are those named in Excuse Letters, under Letter settings. Their role and what they open stay the same."
      >
        {departmentOf && (
          <DepartmentsForm
            accounts={accounts}
            roles={roles}
            member={departmentOf}
            departments={departments}
            onCancel={() => setDepartmentOf(null)}
            onDone={(next) => { setMembers((ms) => ms && ms.map((x) => (x.uid === next.uid ? next : x))); setDepartmentOf(null); }}
          />
        )}
      </Sheet>
      <Sheet
        open={cardOf !== null}
        onOpenChange={(o) => !o && setCardOf(null)}
        title={cardOf ? `${cardOf.name}'s ID card` : 'ID card'}
        description="Which intern this account is for. When HR marks their internship as finished, Keystone reminds you of the account."
      >
        {cardOf && known && (
          <CardForm
            accounts={accounts}
            member={cardOf}
            members={members ?? []}
            known={known}
            onCancel={() => setCardOf(null)}
            onDone={(next) => { changed(next); setCardOf(null); }}
          />
        )}
      </Sheet>
    </>
  );
}

function Accounts() {
  const app = useModuleApp();
  const { state } = useKeystone();
  const accounts = app.service(SERVICES.accounts);

  if (accounts) return <Members accounts={accounts} desk={app.service(SERVICES.roles)} departments={app.service(SERVICES.departments)?.list(state) ?? []} />;

  return (
    <>
      <ScreenHeader title="User Accounts" line={NO_SIGN_IN} />
      <Panel>
        <EmptyState text={CLOUD_ONLY} />
      </Panel>
    </>
  );
}

export const accountsModule: ModuleDef = {
  id: ID,
  title: 'User Accounts',
  blurb: 'Who can open APG’s records, and their roles.',
  order: 93,
  settings: 'admin',
  icon: Users,
  logTags: { [TAG]: 'User Accounts' },
  Screen: Accounts,
};
