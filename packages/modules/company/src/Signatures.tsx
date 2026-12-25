import { Button, EmptyState, Panel, SelectInput, SettingRow, Sheet, useConfirm } from '@keystone/ui';
import { useEffect, useState } from 'react';
import { companyOf, sentenceOf, SERVICES, type MemberAccount } from '@keystone/core';
import { SIGNATURE_PIXELS, SignatoryPicker, SignaturePad, trimSignature, useKeystone, useModuleApp } from '@keystone/kit';
import { linkRefusal, setSignature, signatureLinked, signerName } from './rules';

// Each signatory's signature, kept with the company's details (docs/adr/0038). Uploaded once, as a scan or a photo, or
// drawn here; every voucher, statement, request and intern's certificate then prints it above that person's name.

/** The most room a signature takes: it is scaled down to fit, and never up. */
const { width: WIDTH, height: HEIGHT } = SIGNATURE_PIXELS;

/** How light a pixel of a scan has to be to count as the paper behind the ink, made see-through. */
const PAPER = 215;

/** A scan or photo of a signature as it is kept: scaled to fit 480 × 160, its paper see-through, as a PNG (trimmed on saving). */
async function signatureImage(bytes: Uint8Array): Promise<string> {
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
  const scale = Math.min(1, WIDTH / bitmap.width, HEIGHT / bitmap.height);
  const canvas = document.createElement('canvas');

  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const g = canvas.getContext('2d');

  if (!g) throw new Error('This computer cannot read images here.');
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i] > PAPER && pixels.data[i + 1] > PAPER && pixels.data[i + 2] > PAPER) pixels.data[i + 3] = 0;
  }

  g.putImageData(pixels, 0, 0);

  return canvas.toDataURL('image/png');
}

/** The box to sign in, saved with its button. */
function DrawSignature({ onSave, onCancel }: { onSave: (image: string) => void; onCancel: () => void }) {
  const [drawn, setDrawn] = useState('');

  return (
    <SignaturePad onSign={setDrawn}>
      <Button onClick={onCancel}>Cancel</Button>
      <Button kind="primary" disabled={!drawn} onClick={() => onSave(drawn)}>Save signature</Button>
    </SignaturePad>
  );
}

/** The choice for a signature no account signs with: never a member's uid, which Firebase makes 28 characters long. */
const NO_ACCOUNT = 'none';

/**
 * The signatures Company Details keeps: whose, each as it prints, to add, replace or remove, and the Keystone account
 * that signs with each (docs/adr/0058). Only an owner changes them.
 */
export function SignaturesPanel({ editable }: { editable: boolean }) {
  const { state, ctx, run, files, notify } = useKeystone();
  const confirm = useConfirm();
  const accounts = useModuleApp().service(SERVICES.accounts);
  const [who, setWho] = useState('');
  const [pad, setPad] = useState(false);
  // Everyone who signs in, with the signature each is linked to; null until read, or where nobody signs in.
  const [people, setPeople] = useState<MemberAccount[] | null>(null);
  const kept = Object.entries(companyOf(state).signatures ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const signedIn = ctx.who?.uid;
  const linking = editable && !!accounts?.linkSignatory && !!people?.length;

  useEffect(() => {
    let live = true;

    if (accounts && signedIn) accounts.list().then((found) => { if (live) setPeople(found); }, () => { if (live) setPeople(null); });

    return () => { live = false; };
  }, [accounts, signedIn]);

  /** Links the signature kept under `name` to the account `uid`, or to none; one account to a signature. */
  const link = async (name: string, uid: string) => {
    const refused = linkRefusal(state, name, ctx);
    const to = people?.find((p) => p.uid === uid);

    if (refused || !accounts?.linkSignatory || !people) {
      notify(refused ?? 'Accounts cannot be linked here.', 'error');

      return;
    }

    try {
      // Whoever signed with it before no longer does.
      for (const p of people) if (p.signatory === name && p.uid !== to?.uid) await accounts.linkSignatory(p.uid, null);

      if (to) await accounts.linkSignatory(to.uid, name);
      setPeople(people.map((p) => {
        if (p.uid === to?.uid) return { ...p, signatory: name };
        const { signatory, ...rest } = p;

        return signatory === name ? rest : p;
      }));
      run((s, c) => signatureLinked(s, name, to?.name ?? null, c));
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }
  };

  // Kept trimmed to its ink, so it is drawn the same size as everyone else's on every paper.
  const save = async (image: string) => {
    const tight = await trimSignature(image).catch(() => image);

    if (run((s, c) => setSignature(s, who, tight, c)).ok) setPad(false);
  };

  const upload = async () => {
    try {
      const file = await files.open([{ name: 'Signature', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]);

      if (file) await save(await signatureImage(file.bytes));
    } catch (e) {
      notify(`That file could not be used as a signature: ${sentenceOf(e)}`, 'error');
    }
  };

  return (
    <Panel as="div" className="mt-4">
      <SettingRow title="Signatures" line="Each person's signature prints above their name on every voucher, statement, request and intern’s certificate they sign.">
      <div className="flex flex-col gap-3.5">
      {editable && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-64 max-w-full">
            <SignatoryPicker anyone label="Whose signature" names={(companyOf(state).certificates ?? []).map((c) => signerName(c.name))} value={who} onChange={setWho} />
          </div>
          <Button disabled={!who.trim()} onClick={() => void upload()}>Upload signature…</Button>
          <Button disabled={!who.trim()} onClick={() => setPad(true)}>Draw signature…</Button>
        </div>
      )}
      {kept.length ? (
        <ul aria-label="Signatures kept" className="m-0 flex list-none flex-col p-0">
          {kept.map(([name, image]) => {
            const holder = people?.find((p) => p.signatory === name);

            return (
              <li key={name} className="flex flex-wrap items-center gap-3 border-t border-line py-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-[13px] font-semibold">{name}</span>
                  {/* The Keystone account that signs with it: what they request, prepare or approve carries it. */}
                  {linking
                    ? <div className="max-w-64">
                      <SelectInput
                        label={`Keystone account for ${name}`}
                        value={holder?.uid ?? NO_ACCOUNT}
                        onChange={(uid) => void link(name, uid)}
                        options={[{ value: NO_ACCOUNT, label: 'No account linked' }, ...(people ?? []).map((p) => ({ value: p.uid, label: p.email ? `${p.name} (${p.email})` : p.name }))]}
                      />
                    </div>
                    : people && <span className="text-xs text-ink-2">{holder ? `Linked to ${holder.name}'s account.` : 'No account linked.'}</span>}
                </div>
                <img src={image} alt={`Signature of ${name}`} className="h-12 w-36 rounded-control bg-white object-contain p-1" />
                {editable && (
                  <Button
                    size="sm"
                    kind="quiet"
                    onClick={() => confirm({ title: `Remove the signature of ${name}?`, body: 'Documents stop printing it, those already printed and exported keep it.', confirm: 'Remove signature', danger: true, onConfirm: () => run((s, c) => setSignature(s, name, null, c)) })}
                  >
                    Remove…
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : <EmptyState text="No signatures yet. Documents leave the line to sign by hand." />}
      </div>
      </SettingRow>
      <Sheet open={pad} onOpenChange={setPad} title={`Signature of ${who}`} description="Sign in the box. It prints as drawn, above the name.">
        {pad && <DrawSignature onSave={save} onCancel={() => setPad(false)} />}
      </Sheet>
    </Panel>
  );
}
