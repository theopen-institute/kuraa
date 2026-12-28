// The answer to a device's request to be yours, saved before it is kept and kept again as the device starts (1040).
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPerson, readPerson, signingFile, signingKey, vouchFor } from '../src/peers/person.js';
import type { YouSource } from '../src/peers/index.js';
import { requestKey } from '../src/peers/holder.js';
import { answerLeft, takeAnswer, type AnswerKept } from '../src/vouchAnswer.js';

const dir = () => mkdtempSync(join(tmpdir(), 'kuraa-vouch-answer-'));
const signingOf = async (file: string) => (await signingKey(signingFile(file))).publicKey.toString('hex');
const plain = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown;
const YOU: YouSource = { workspace: { id: 'ab'.repeat(16), secret: 'cd'.repeat(32), forkedFrom: null, genesis: null, branch: 'main', records: [] }, from: { key: 'ef'.repeat(32), name: 'Laptop' } };

describe('an answer to a device’s request, saved before it is kept (1040)', () => {
  const before = process.env.KURAA_PERSON;
  let a = '';
  let b = '';
  let handed: { you: YouSource; person: string }[] = [];
  let taken = 0;
  const kept: AnswerKept = {
    handed: async (you, person) => void handed.push({ you, person }),
    unhanded: async () => void taken++,
    log: () => undefined,
  };
  beforeEach(() => {
    a = join(dir(), 'person.json');
    b = join(dir(), 'person.json');
    handed = [];
    taken = 0;
    process.env.KURAA_PERSON = a;
  });
  afterEach(() => {
    process.env.KURAA_PERSON = before;
  });
  const answerFile = () => join(dirname(b), 'vouch-answer.json');

  it('keeps what it brings, and leaves nothing to do again', async () => {
    const holder = await createPerson('Ada', a);
    const offered = await requestKey(b);
    const r = { vouched: plain(vouchFor(holder, offered.key.publicKey.toString('hex'), 'Ada', { box: offered.box })), you: YOU };
    const { asked, you } = await takeAnswer(r, offered, b, kept);
    expect(asked.pending).toBe(false);
    expect(you?.workspace.id).toBe(YOU.workspace.id);
    expect((await readPerson(b))?.id).toBe(holder.id);
    expect(handed).toEqual([{ you: YOU, person: holder.id }]);
    expect(existsSync(answerFile())).toBe(false);
    expect(await answerLeft(b, kept)).toBe(false);
  });

  it('is kept as the device starts, where it was stopped before any of it was: the same device, your settings’ place noted', async () => {
    const holder = await createPerson('Ada', a);
    const offered = await requestKey(b);
    const own = offered.key.publicKey.toString('hex');
    // Stopped right after the answer was saved.
    writeFileSync(answerFile(), JSON.stringify({ r: { vouched: plain(vouchFor(holder, own, 'Ada', { box: offered.box })), you: YOU } }));
    expect(await answerLeft(b, kept)).toBe(true);
    expect((await readPerson(b))?.id).toBe(holder.id);
    expect(await signingOf(b)).toBe(own);
    expect(handed).toEqual([{ you: YOU, person: holder.id }]);
    expect(existsSync(answerFile())).toBe(false);
    // And stopped after all of it was kept but the file's removal: kept twice, nothing changes.
    writeFileSync(answerFile(), JSON.stringify({ r: { vouched: plain(vouchFor(holder, own, 'Ada', { box: offered.box })), you: YOU } }));
    expect(await answerLeft(b, kept)).toBe(true);
    expect(await signingOf(b)).toBe(own);
  });

  it('keeps the key made for the request, where another identity was here: its secret was saved with the answer', async () => {
    const holder = await createPerson('Ada', a);
    process.env.KURAA_PERSON = b;
    await createPerson('Someone else', b);
    const offered = await requestKey(b);
    expect(offered.pending).toBe(true);
    const made = offered.key.publicKey.toString('hex');
    writeFileSync(answerFile(), JSON.stringify({
      r: { vouched: plain(vouchFor(holder, made, 'Ada', { box: offered.box })) },
      made: (offered.key as { secretKey: Buffer }).secretKey.toString('hex'),
    }));
    expect(await answerLeft(b, kept)).toBe(true);
    expect((await readPerson(b))?.id).toBe(holder.id);
    expect(await signingOf(b)).toBe(made);
  });

  it('drops one that does not vouch for this device, and takes back the note of your settings’ place', async () => {
    const holder = await createPerson('Ada', a);
    const offered = await requestKey(b);
    const r = { vouched: plain(vouchFor(holder, 'ab'.repeat(32), 'Ada', { box: offered.box })), you: YOU };
    await expect(takeAnswer(r, offered, b, kept)).rejects.toThrow('does not vouch');
    expect(taken).toBe(1);
    expect(await readPerson(b)).toBeNull();
    expect(existsSync(answerFile())).toBe(false);
  });

  it('stays on the disk where it could not be kept just now, and is kept as the device next starts', async () => {
    const holder = await createPerson('Ada', a);
    const offered = await requestKey(b);
    const r = { vouched: plain(vouchFor(holder, offered.key.publicKey.toString('hex'), 'Ada', { box: offered.box })), you: YOU };
    // The note of your settings' place cannot be written (a full disk, a key store locked): nothing is kept.
    let failing = true;
    const now: AnswerKept = { ...kept, handed: async (you, person) => (failing ? Promise.reject(new Error('ENOSPC: no space left on device')) : kept.handed(you, person)) };
    await expect(takeAnswer(r, offered, b, now)).rejects.toThrow('ENOSPC');
    expect(existsSync(answerFile())).toBe(true);
    // Still failing at the next start: still there.
    expect(await answerLeft(b, now)).toBe(false);
    expect(existsSync(answerFile())).toBe(true);
    failing = false;
    expect(await answerLeft(b, now)).toBe(true);
    expect((await readPerson(b))?.id).toBe(holder.id);
    expect(handed).toEqual([{ you: YOU, person: holder.id }]);
    expect(existsSync(answerFile())).toBe(false);
  });

  it('drops one left from before another identity came to be here', async () => {
    const holder = await createPerson('Ada', a);
    const offered = await requestKey(b);
    writeFileSync(answerFile(), JSON.stringify({ r: { vouched: plain(vouchFor(holder, offered.key.publicKey.toString('hex'), 'Ada', { box: offered.box })), you: YOU }, was: null }));
    process.env.KURAA_PERSON = b;
    const other = await createPerson('Someone else', b);
    expect(await answerLeft(b, kept)).toBe(false);
    expect((await readPerson(b))?.id).toBe(other.id);
    expect(existsSync(answerFile())).toBe(false);
  });
});
