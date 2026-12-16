// The server at the meeting point (0806, step 2): whom it waits for (its owner and admins, and whoever has a server device
// here, by the backup key each one's log names now), and what it answers the holder of that key.
import crypto from 'hypercore-crypto';
import { describe, expect, it, vi } from 'vitest';
import { backupOf, incept, resolveIdentity, type HubQueries, type MeetingAnswer } from '@kuraa-writer/host';

const given: { backups?: () => Promise<string[]>; answer?: (b: string) => Promise<MeetingAnswer | null> } = {};

vi.mock('@kuraa-writer/host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kuraa-writer/host')>()),
  meetingPoint: async () => ({
    meetKeyPair: () => ({ publicKey: Buffer.alloc(32, 1), secretKey: Buffer.alloc(64, 1) }),
    listenAtMeeting: async (o: typeof given) => {
      Object.assign(given, o);
      return { refresh: async () => undefined, close: async () => undefined };
    },
  }),
}));

const { ServerMeeting } = await import('../src/meeting.js');

function identity() {
  const recovery = crypto.keyPair();
  const events = [incept(crypto.keyPair(), recovery, Date.now(), backupOf(recovery))];
  return { id: resolveIdentity(events)!.id, events, backup: backupOf(recovery) };
}

describe('the server at the meeting point (0806, step 2)', () => {
  it('waits for its people by their backup keys, and answers with their log, their workspaces and their store', async () => {
    const ada = identity();
    const bo = identity();
    const xwing = 'e'.repeat(2432);
    const signing = crypto.keyPair();
    const hub = {
      // Bo's log known to its workspaces alone; Ada's kept as she paired.
      identityLog: async (p: string) => (p === bo.id ? bo.events : null),
      workspacesOf: async (p: string) => (p === ada.id ? [{ id: 'w1', workspace: 'a'.repeat(32), name: 'Book' }] : []),
      source: async () => ({
        workspace: { id: 'a'.repeat(32), secret: 'b'.repeat(64), forkedFrom: null, genesis: null, branch: 'main', records: [] },
        from: { key: 'c'.repeat(64), name: 'server', tcp: '127.0.0.1:4000' },
        name: 'Book',
      }),
      backupXwingOf: async (p: string, b: string) => (p === ada.id && b === ada.backup ? xwing : null),
      // Its workspaces' meeting places (0828): none here, and no one else's key in them.
      meetingPlaces: async () => [],
      meetingFor: async () => null,
    } as unknown as HubQueries;
    const you = { workspace: { id: 'd'.repeat(32), secret: 'b'.repeat(64), forkedFrom: null, genesis: null, branch: 'main', records: [] }, from: { key: 'f'.repeat(64), name: 'laptop', tcp: '127.0.0.1:1' }, seal: 'secret' };
    const m = new ServerMeeting({
      signing: signing as never, name: () => 'Home', hub,
      people: () => [{ id: ada.id, name: 'Ada', events: ada.events }, { id: bo.id, name: 'Bo' }, { id: ada.id, name: 'Ada' }],
      youOf: async (p) => (p === ada.id ? you : null),
    });
    await m.start();
    expect((await given.backups!()).sort()).toEqual([ada.backup, bo.backup].sort());

    const a = (await given.answer!(ada.backup))!;
    // Sealed to the X-Wing half a workspace here has named; the address it takes connections on here never said.
    expect(a.sealTo).toBe(xwing);
    expect(a.met).toMatchObject({ person: ada.id, name: 'Ada', events: ada.events, server: { key: signing.publicKey.toString('hex'), name: 'Home' } });
    expect(a.met.workspaces).toEqual([expect.objectContaining({ name: 'Book', from: { key: 'c'.repeat(64), name: 'server' } })]);
    expect(a.met.you).toEqual({ workspace: you.workspace, from: { key: 'f'.repeat(64), name: 'laptop' } });
    // Bo's: to his backup key itself, none named; no workspace, no store.
    const b = (await given.answer!(bo.backup))!;
    expect(b.sealTo).toBe(bo.backup);
    expect(b.met).toMatchObject({ person: bo.id, workspaces: [], you: null });
    // A key it does not wait for: nothing.
    expect(await given.answer!(identity().backup)).toBeNull();
    await m.close();
  });
});
