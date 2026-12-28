import { Button, Checkbox, EmptyState, Field, FieldGroup, FieldMarks, Panel, Register, ScreenHeader, SelectInput, Sheet, SheetActions, TextInput, Tip, useConfirm, type Column, type Refusal } from '@keystone/ui';
import { canTick, DASH, editsRoles, fieldsOf, sentenceOf, SERVICES, type Accounts, type MemberAccount, type MemberRole, type Roles as RolesDesk } from '@keystone/core';
import { RAIL_SECTIONS, useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { KeyRound } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  checkRole, CLOUD_ONLY, deleteRefusal, draftOf, ID, LINE, listed, NEW_ROLE, newRoleFrom, NO_SIGN_IN, roleRows, roleSaved, roleTakenBack, TAG, tickGroups, withTick,
  type RoleDraft, type RoleRow, type TickGroup,
} from './rules';

/** The boxes to tick for a role, and for a new one its name and the role it starts from. */
function RoleForm({ desk, draft, roles, groups, onDone, onCancel }: {
  desk: RolesDesk; draft: RoleDraft; roles: MemberRole[]; groups: TickGroup[]; onDone: () => void; onCancel: () => void;
}) {
  const { ctx, run, registry } = useKeystone();
  const [d, setD] = useState(draft);
  const [error, setError] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);
  const said = useId();
  const starts = roles.filter(canTick);
  const from = roles.find((r) => r.id === d.from);
  // The role other APG systems know this one as: the one Keystone came with that it was made from.
  const known = roles.find((r) => r.id === (from?.kind ?? from?.id));
  const everyone = registry.modules.flatMap((m) => (m.opensTo === 'everyone' && !m.settings ? [m.title] : []));

  const start = (id: string) => {
    const r = starts.find((x) => x.id === id);

    if (r) setD(newRoleFrom(r, groups, d.name));
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const role = checkRole(d, roles, registry.modules, groups, ctx.who);

      await desk.save(role);
      run((s, c) => roleSaved(s, role, !d.editing, groups, c));
      onDone();
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" aria-label={d.editing ? `What ${draft.name} opens` : 'New role'} onSubmit={(e) => void save(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        {(!d.editing || from?.kind) && (
          <Field name="name" label="Name">
            <TextInput autoFocus capitalize autoComplete="off" placeholder="Executive Assistant" value={d.name} onChange={(name) => setD({ ...d, name })} />
          </Field>
        )}
        {!d.editing && (
          <Field name="from" label="Start from" hint={known ? `Fills in the ticks below. Other APG systems will treat this role as ${known.label}.` : 'The role closest to it. You then change the ticks.'}>
            <SelectInput
              label="Start from"
              value={d.from}
              onChange={start}
              options={starts.map((r) => ({ value: r.id, label: r.label }))}
            />
          </Field>
        )}
      </FieldMarks>
      {d.from && groups.map((g) => (
        <FieldGroup key={g.title} legend={g.title}>
          <div className="clear-both grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {g.ticks.map((t) => (
              <Checkbox key={`${t.of}:${t.id}`} checked={d[t.of].includes(t.id)} onChange={(on) => setD(withTick(d, t, on))}>{t.label}</Checkbox>
            ))}
          </div>
        </FieldGroup>
      ))}
      {d.from && <p className="m-0 text-[13px] text-pretty text-ink-2">Every role also opens {listed(everyone)}.</p>}
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>}
        <Button onClick={onCancel}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : d.editing ? 'Save changes' : 'Make role'}</Button>
      </SheetActions>
    </form>
  );
}

/** Every role and what it opens, for the CEO and IT to change. */
function RoleList({ desk, accounts }: { desk: RolesDesk; accounts?: Accounts }) {
  const { ctx, run, notify, registry } = useKeystone();
  const confirm = useConfirm();
  const [roles, setRoles] = useState<MemberRole[] | null>(null);
  const [members, setMembers] = useState<MemberAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<RoleDraft | null>(null);
  const groups = useMemo(() => tickGroups(registry.modules, RAIL_SECTIONS, registry.connectors), [registry]);

  const read = useCallback(async () => {
    try {
      const [now, who] = await Promise.all([desk.list(), accounts?.list() ?? []]);

      setRoles(now);
      setMembers(who);
      setError(null);
    } catch (e) {
      setError(sentenceOf(e));
    }
  }, [desk, accounts]);

  useEffect(() => { void read(); }, [read]);

  const takeBack = async (r: MemberRole) => {
    try {
      await desk.remove(r.id);
      run((s, c) => roleTakenBack(s, r, c));
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }

    await read();
  };

  const mayEdit = editsRoles(ctx.who, roles ?? registry.roles);

  const columns: Column<RoleRow>[] = [
    { key: 'name', header: 'Role', width: 150, stack: 'lead', cell: (r) => <Tip text={r.name} says="cut"><span className="block truncate font-semibold text-ink">{r.name}</span></Tip> },
    { key: 'opens', header: 'Opens', cell: (r) => <span className="line-clamp-2 py-1 whitespace-normal text-ink-2">{r.opens}</span> },
    {
      key: 'people', header: 'People', width: 180, stack: 'more',
      cell: (r) => (r.people.length ? <Tip text={listed(r.people)} says="cut"><span className="block truncate text-ink-2">{listed(r.people)}</span></Tip> : <span className="text-ink-3">{DASH}</span>),
    },
  ];

  return (
    <>
      <ScreenHeader
        title="Roles"
        line={LINE}
        actions={mayEdit && <Button kind="primary" disabled={!roles} onClick={() => setDraft(NEW_ROLE)}>New role</Button>}
      />
      <Panel>
        {error && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p role="alert" className="m-0 text-[13px] text-pretty text-bad">{error}</p>
            <Button size="sm" onClick={() => void read()}>Try again</Button>
          </div>
        )}
        <Register
          label="Roles"
          columns={columns}
          rows={roles ? roleRows(roles, members, groups) : []}
          rowKey={(r) => r.id}
          rowLabel={(r) => r.name}
          opens={(r) => mayEdit && !!r.role}
          onOpen={(r) => r.role && setDraft(draftOf(r.role, groups))}
          actions={(r) => {
            const { role } = r;

            if (!mayEdit || !role) return [];

            return [
              { label: 'Edit…', onSelect: () => setDraft(draftOf(role, groups)) },
              { label: 'New role from this…', onSelect: () => setDraft(newRoleFrom(role, groups)) },
              ...(role.kind ? [{
                label: 'Delete…', danger: true,
                onSelect: () => {
                  const refusal = deleteRefusal(r);

                  if (refusal) return notify(refusal, 'error');
                  confirm({ title: `Delete ${r.name}?`, body: 'Nobody has this role, so nobody\'s screens change.', confirm: 'Delete role', danger: true, onConfirm: () => void takeBack(role) });
                },
              }] : role.ticked ? [{
                label: 'Put back as it came…',
                onSelect: () => confirm({
                  title: `Put ${r.name} back?`, body: `It opens what Keystone came with again, for everyone with the role, the next time they open Keystone. What was ticked is forgotten.`,
                  confirm: 'Put back', onConfirm: () => void takeBack(role),
                }),
              }] : []),
            ];
          }}
          empty={<EmptyState text="Reading the roles…" />}
        />
      </Panel>
      <Sheet
        open={draft !== null}
        onOpenChange={(o) => !o && setDraft(null)}
        title={draft?.editing ? `Edit ${draft.name}` : 'New role'}
        description={draft?.editing ? 'Tick what it opens. It changes for everyone with the role, the next time they open Keystone.' : 'Tick what it opens. The CEO then gives it to a person in User Accounts.'}
      >
        {draft && roles && (
          <RoleForm key={draft.editing ?? `new-${draft.from}`} desk={desk} draft={draft} roles={roles} groups={groups} onCancel={() => setDraft(null)} onDone={() => { setDraft(null); void read(); }} />
        )}
      </Sheet>
    </>
  );
}

function Roles() {
  const app = useModuleApp();
  const desk = app.service(SERVICES.roles);

  if (desk) return <RoleList desk={desk} accounts={app.service(SERVICES.accounts)} />;

  return (
    <>
      <ScreenHeader title="Roles" line={NO_SIGN_IN} />
      <Panel>
        <EmptyState text={CLOUD_ONLY} />
      </Panel>
    </>
  );
}

export const rolesModule: ModuleDef = {
  id: ID,
  title: 'Roles',
  blurb: 'What each kind of account opens.',
  order: 93.5,
  opensTo: 'admins',
  settings: 'admin',
  icon: KeyRound,
  logTags: { [TAG]: 'Roles' },
  Screen: Roles,
};
