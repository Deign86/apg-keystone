import { FirebaseError, initializeApp } from 'firebase/app';
import { afterEach, describe, expect, it, vi } from 'vitest';
import csp from '../../src-tauri/tauri.conf.json';
import { explainListIt, listingOwners } from '../platform/list-it';

// Asking List-It's findOwner (docs/adr/0096) against a stand-in for its server, as the Firebase SDK reaches it.

const app = initializeApp({ projectId: 'apg-keystone', apiKey: 'demo', appId: 'demo' }, 'list-it-test');

type Answer = { result?: { folderIds?: string[] }; error?: { status: string; message: string } };

/** A server that answers every question this way. */
const answers = (status: number, body: Answer) => {
  const asked = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

  vi.stubGlobal('fetch', asked);

  return asked;
};

afterEach(() => vi.unstubAllGlobals());

describe('asking List-It whose listings a number is on', () => {
  it('asks findOwner, at an address the desktop app may reach, and gives back the folders', async () => {
    const asked = answers(200, { result: { folderIds: ['1AbCdEfGhIjKlMnOp'] } });

    expect(await listingOwners(app).find('09175550142')).toEqual(['1AbCdEfGhIjKlMnOp']);
    const [url, init] = asked.mock.calls[0];

    expect(String(url)).toBe('https://asia-southeast1-apg-keystone.cloudfunctions.net/findOwner');
    expect(init?.body).toBe(JSON.stringify({ data: { words: '09175550142' } }));
    expect(csp.app.security.csp).toContain(new URL(String(url)).origin);
  });

  it('never reads a refusal, a failure or a strange answer as "no listing has it"', async () => {
    answers(403, { error: { status: 'PERMISSION_DENIED', message: 'Your account can’t do this.' } });
    await expect(listingOwners(app).find('09175550142')).rejects.toThrow('List-It does not open for this account yet');
    answers(500, { error: { status: 'INTERNAL', message: 'INTERNAL' } });
    await expect(listingOwners(app).find('09175550142')).rejects.toThrow('List-It could not be reached');
    answers(200, { result: {} });
    await expect(listingOwners(app).find('09175550142')).rejects.toThrow('List-It could not be reached');
    expect(explainListIt(new FirebaseError('functions/unauthenticated', ''))).toContain('does not open for this account');
  });
});
