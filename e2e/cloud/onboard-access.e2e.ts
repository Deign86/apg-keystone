import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asMember,
  bytes,
  commitAs,
  deleteAsMember,
  emptyCloud,
  emptyFiles,
  fileAs,
  idToken,
  list,
  makeAccount,
  setAs,
  setMember,
  setMemberFieldAs,
  time,
  whole,
  words,
  type Account,
  type Role,
} from './emulators';

// Who opens APG Onboard and APG Certify (docs/adr/0088). It holds interns' medical papers and clearances, so the rules open its records,
// its files, interns' links and what they sent, and Certify's records and files, only to the CEO, staff, and HR's and IT's interns. Accounting's and
// marketing's interns, and a role nobody named here, open none of it, whichever app they ask with. Daily Progress
// stays open to every member.

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

const TOKEN = 'k3x9Q2mZ7pLr4Tn8Vw1yBc5D';
const PAPER = 'keystone/apg/files/isys-onboard/0b1c-medical.pdf';
const AWARD = 'keystone/apg/files/isys-certify/9f8e-award.pdf';
const SENT = `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrSt-0.pdf`;
const PDF = { type: 'application/pdf', bytes: new TextEncoder().encode('%PDF-1.4\n%medical\n') };

const head = (by: Account, version = 1) => ({ version: whole(version), savedAt: words('2026-12-25T02:00:00.000Z'), savedBy: words('Ana Cruz'), uid: words(by.uid), parts: whole(1) });
const database = { data: bytes(new TextEncoder().encode('SQLite format 3')) };
const link = { view: words('{}'), email: words('juan@example.com'), expiresAt: time(new Date(Date.now() + 86_400_000)), updatedAt: time(new Date()) };
const lastDay = (by: Account) => ({ id: words('APG-2026-101'), endedOn: words('2026-12-22'), by: words(by.uid), at: words('2026-12-22T02:00:00Z') });

/** What these roles are answered for everything of Onboard's and Certify's: read and saved. */
async function everythingOf(who: Account) {
  const token = await idToken(who);

  return {
    records: await asMember(token, '/isys_onboard/head'),
    part: await asMember(token, '/isys_onboard/v1p0'),
    save: await commitAs(token, [['/isys_onboard/v2p0', database], ['/isys_onboard/head', head(who, 2)]]),
    links: await asMember(token, '/isys_links'),
    link: await asMember(token, `/isys_links/${TOKEN}`),
    inbox: await asMember(token, `/isys_links/${TOKEN}/inbox`),
    publish: await commitAs(token, [[`/isys_links/${TOKEN}`, link]]),
    lastDay: await commitAs(token, [['/internended/APG-2026-101', lastDay(who)]]),
    paper: await fileAs(token, PAPER),
    keep: await fileAs(token, 'keystone/apg/files/isys-onboard/2c3d-nbi.pdf', PDF),
    certificates: await asMember(token, '/isys_certify/head'),
    certificatePart: await asMember(token, '/isys_certify/v1p0'),
    certify: await commitAs(token, [['/isys_certify/v2p0', database], ['/isys_certify/head', head(who, 2)]]),
    award: await fileAs(token, AWARD),
    keepAward: await fileAs(token, 'keystone/apg/files/isys-certify/4e5f-award.pdf', PDF),
  };
}

async function startOnboard() {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const token = await idToken(hr);

  expect(await commitAs(token, [['/isys_onboard/v1p0', database], ['/isys_onboard/head', head(hr)], [`/isys_links/${TOKEN}`, link]])).toBe(200);
  expect(await commitAs(token, [['/isys_certify/v1p0', database], ['/isys_certify/head', head(hr)]])).toBe(200);
  expect(await fileAs(token, PAPER, PDF)).toBe(200);
  expect(await fileAs(token, AWARD, PDF)).toBe(200);
}

for (const role of ['owner', 'staff', 'hr', 'hr-intern', 'it-intern'] satisfies Role[]) {
  test(`Onboard and Certify open for ${role}`, async () => {
    await startOnboard();
    const answers = await everythingOf(await makeAccount(role, 'Ben Santos'));

    expect(Object.entries(answers).filter(([, status]) => status !== 200)).toEqual([]);
  });
}

for (const role of ['marketing', 'intern', 'accounting-intern', 'marketing-intern'] satisfies Role[]) {
  test(`Onboard and Certify open nothing for ${role}, who still opens Daily Progress`, async () => {
    await startOnboard();
    const who = await makeAccount(role, 'Ben Santos');
    const token = await idToken(who);

    expect(Object.entries(await everythingOf(who)).filter(([, status]) => status !== 403)).toEqual([]);
    expect(await deleteAsMember(token, '/isys_onboard/v1p0')).toBe(403);
    expect(await deleteAsMember(token, '/isys_certify/v1p0')).toBe(403);
    expect(await deleteAsMember(token, `/isys_links/${TOKEN}`)).toBe(403);
    // What an intern sent from their link, waiting to be taken in.
    expect(await fileAs(token, SENT)).toBe(403);

    expect(await commitAs(token, [['/isys_progress/v1p0', { text: words('{}') }], ['/isys_progress/head', head(who)]])).toBe(200);
  });
}

test('changing a member to a role that does not open Onboard closes both to them at once', async () => {
  await startOnboard();
  const who = await makeAccount('hr-intern', 'Ben Santos');
  const token = await idToken(who);

  expect(await asMember(token, '/isys_onboard/head')).toBe(200);
  await setMember(who.uid, 'marketing-intern', 'Ben Santos');
  expect(await asMember(token, '/isys_onboard/head')).toBe(403);
  expect(await fileAs(token, PAPER)).toBe(403);
  expect(await asMember(token, '/isys_certify/head')).toBe(403);
  expect(await fileAs(token, AWARD)).toBe(403);
});

test('a role ticked on the Roles screen opens both, or neither, as ticked, whatever role it was made from (docs/adr/0095)', async () => {
  await startOnboard();
  const owner = await makeAccount('owner');
  const ownerToken = await idToken(owner);
  const tick = (id: string, kind: string, opens: string[]) => setAs(ownerToken, `/roles/${id}`, { name: words('Aide'), kind: words(kind), opens: list(opens.map(words)), gives: list([]), lists: list([]), by: words(owner.uid) });
  const answers = async (who: Account) => Object.values(await everythingOf(who)).filter((status) => status === 200).length;
  const mara = await makeAccount('marketing', 'Mara Sy');
  const hugo = await makeAccount('hr', 'Hugo Tan');

  expect(await tick('front', 'marketing', ['onboard', 'certify'])).toBe(200);
  expect(await tick('back', 'hr', ['directory'])).toBe(200);
  expect(await setMemberFieldAs(ownerToken, mara.uid, 'madeRole', 'front')).toBe(200);
  expect(await setMemberFieldAs(ownerToken, hugo.uid, 'madeRole', 'back')).toBe(200);
  expect(await answers(mara)).toBe(15);
  expect(await answers(hugo)).toBe(0);
  // A role Keystone came with, ticked otherwise, too.
  expect(await setMemberFieldAs(ownerToken, hugo.uid, 'madeRole', '')).toBe(200);
  expect(await answers(hugo)).toBe(15);
  expect(await tick('hr', 'hr', ['directory'])).toBe(200);
  expect(await answers(hugo)).toBe(0);
});
