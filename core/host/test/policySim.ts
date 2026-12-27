// People, devices and real invite links over the real Identity and Checkpointing, on copies that pass each other
// their records (from the review of 24 December, 1013): what policy-apart.test.ts plays its histories with.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { handoverMessage } from '../src/peers/policyOps.js';
import { Identity } from '../src/peers/identity.js';
import { Checkpointing } from '../src/peers/checkpointing.js';
import { revokeKeyMessage, sign, recordKey } from '../src/peers/records.js';
import { identityId, incept, rotate, type KeyEvent } from '../src/peers/kel.js';
import { decodeLink } from '../src/peers/invite.js';
import type { Person } from '../src/peers/person.js';
import type { WorkspaceIdentity } from '../src/peers/config.js';
import { repositoryAt } from '../src/repositoryAt.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const dirs: string[] = [];
export const clean = () => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); };
const template = mkdtempSync(join(tmpdir(), 'kuraa-t-'));
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: template });

export interface P { name: string; id: string; key: Key; recovery: Key; events: KeyEvent[]; person: Person }
export function someone(name: string): P {
  const key = crypto.keyPair(), recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  const events: KeyEvent[] = [icp];
  const id = identityId(icp);
  return { name, id, key, recovery, events, person: { id, name, events, publicKey: key.publicKey, secretKey: key.secretKey } as unknown as Person };
}
export interface Dev { id: Identity; self: string; key: Key; p: P; cp: Checkpointing; label: string; on: boolean }
export async function device(p: P, label: string, ws?: WorkspaceIdentity | null, pin?: string | null): Promise<Dev> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-s-'));
  dirs.push(dir);
  execFileSync('cp', ['-R', join(template, '.git'), dir]);
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  if (ws) await id.adopt(ws); else await id.found();
  if (pin) await id.setPin(pin);
  const self = hex(await id.deviceKey());
  const key = crypto.keyPair();
  const cp = new Checkpointing({ identity: id, self: () => self, signing: async () => key as never, mayWrite: () => true, told: async () => undefined, log: () => undefined });
  return { id, self, key, p, cp, label, on: true };
}
const BOX = 'cd'.repeat(32);
export async function says(d: Dev) {
  await d.id.signsWith(d.key as never);
  await d.id.publishIdentity(d.p.events);
  await d.id.vouch(d.p.person, d.key as never, { box: BOX });
}
export const give = async (a: Dev, b: Dev) => { await b.id.takeRecords(JSON.parse(JSON.stringify(await a.id.records()))); };
export async function meet(a: Dev, b: Dev) {
  if (a === b) return;
  // As connections go: neither with one it reads as out.
  if ((await a.id.devices()).out.has(b.self) || (await b.id.devices()).out.has(a.self)) return;
  await give(a, b); await give(b, a);
}
export const role = async (d: Dev, p: P) => (await d.id.policy()).role(p.id);
export const revokeBy = (d: Dev, key: Key) => d.id.revokeKey(d.p.id, hex(d.p.key), hex(key), sign(revokeKeyMessage(hex(key)), d.p.key as never, 'identity'), [], { secret: false });
export async function recover(d: Dev, keep: Key[]) {
  const next = crypto.keyPair();
  d.p.events.push(rotate(d.p.events, d.p.recovery, next, keep.map(hex)));
  d.p.key = d.p.recovery; d.p.recovery = next;
  Object.assign(d.p.person, { publicKey: d.p.key.publicKey, secretKey: d.p.key.secretKey });
  await d.id.publishIdentity(d.p.events);
  await d.id.vouch(d.p.person, d.key as never, { box: BOX });
}
/** A real invite link made on `by`, used by a new person, let in by `by`. */
/**
 * Let in, the join made without the word that let it in among what it had seen: as by a device whose clock was behind,
 * the admit, dated ahead, held back as it came (the audit of 24 December).
 */
export async function letInBeside(by: Dev, p: P): Promise<Dev> {
  const l = decodeLink(await by.id.createLink(null, true, undefined, { key: by.key as never }));
  const d = await device(p, `${p.name}'s`, (await by.id.workspace())!, await by.id.pin());
  await give(by, d);
  await says(d);
  await d.id.joinPolicy(l, d.key as never);
  await by.id.admit(l.id, hex(d.key), by.key as never);
  await by.id.useLink(l.id);
  await give(d, by); await give(by, d);
  return d;
}
export async function letIn(by: Dev, p: P, once = true): Promise<Dev | null> {
  const text = await by.id.createLink(null, once, undefined, { key: by.key as never });
  const l = decodeLink(text);
  const ws = (await by.id.workspace())!;
  const d = await device(p, `${p.name}'s`, ws, await by.id.pin());
  if (await by.id.refuseGrant(l) || await by.id.refuseLetIn(l, hex(by.key))) return null;
  await by.id.admit(l.id, hex(d.key), by.key as never);
  if (once) await by.id.useLink(l.id);
  await give(by, d);
  await says(d);
  await d.id.joinPolicy(l, d.key as never);
  await give(d, by); await give(by, d);
  return d;
}
export const removeP = (d: Dev, p: P) => d.id.adminOp({ t: 'revoke', group: 'workspace', who: p.id, cutoff: [] } as never, d.key as never);
export const grant = (d: Dev, p: P, r: 'admin' | 'member') => d.id.adminOp({ t: 'grant', group: 'workspace', who: p.id, role: r } as never, d.key as never);
export async function found(p: P) {
  const d = await device(p, `${p.name}-1`);
  await says(d);
  await d.id.ensureGenesis(p.id, d.key as never, true);
  return d;
}
export async function another(d: Dev, label: string) {
  const n = await device(d.p, label, await d.id.workspace(), await d.id.pin());
  await give(d, n);
  await says(n);
  await give(n, d); await give(d, n);
  return n;
}
export { hex, recordKey };
/**
 * The workspace handed on by `d`'s person, their identity's own act (0979), as People does it (members.ts,
 * makeOwner): on the device that confirms the changes, all it holds confirmed first (1052).
 */
export async function handOver(d: Dev, to: P) {
  if (!(await d.cp.placesHere())) throw new Error('not the device that confirms the changes');
  await d.cp.placeAll();
  await d.id.handOver(to.id, d.key as never, async (ask) => ({ personKey: hex(d.p.key), given: crypto.sign(handoverMessage(ask.workspace, ask.genesis, { who: ask.who }, ask.n, ask.signer), d.p.key.secretKey).toString('hex') }));
}
