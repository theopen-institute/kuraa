// The answer to this device's request to be yours, saved before any of it is kept (docs/decisions/1037): the vouch for
// its key, its X-Wing key as your identity named it, and where your settings are and the key they are sealed with, as
// the one keeping your identity gave them (its words answered, 0454; a server's sign-in, 0611). Keeping it is several
// writes (the key asked with, the vouch, your identity's public half, the X-Wing statement, the settings' key, the note
// of where your settings are): a device stopped among them came back signed in and holding none of your settings, for
// good. So the answer is on the disk first, kept from there, and kept again as the device next starts where it was
// stopped before the end: each write is the same done twice.
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readIfThere } from './base/files.js';
import { keyFromSecret, writePrivate } from './base/keys.js';
import { keepSealKey } from './sealing.js';
import { loadHolder, loadPerson, type AskedKey, type YouGiven } from './peers/index.js';

/** What the one keeping your identity answers a device's request with. */
export interface VouchAnswer {
  vouched?: unknown;
  xwing?: unknown;
  you?: unknown;
}

const answerFile = (person: string): string => join(dirname(person), 'vouch-answer.json');

/** What keeping an answer is given: where the note of your settings' place is written, and the log. */
export interface AnswerKept {
  handed(you: YouGiven, person: string): Promise<void>;
  /** That note taken back: the answer was not kept. */
  unhanded(): Promise<void>;
  log(message: string): void;
}

/**
 * The answer saved (answerFile), with the key made for the request where it asked with one (its secret is nowhere else
 * until the vouch is kept), then kept (keepAnswer), then let go of. What it came to: the key it is for, and your
 * settings' place where it gave one.
 */
export async function takeAnswer(r: VouchAnswer, offered: AskedKey, here: string, o: AnswerKept): Promise<{ asked: AskedKey; you: YouGiven | null }> {
  // The file the request was made for, pinned then (0479): the answer comes later, to that person's keys.
  const person = offered.file ?? here;
  await writePrivate(answerFile(person), JSON.stringify({ r, ...(offered.pending ? { made: offered.key.secretKey.toString('hex') } : {}) }));
  try {
    return await keepAnswer(r, offered, person, o);
  } finally {
    // Kept, or refused (not a vouch for this device): either way nothing to do again.
    await rm(answerFile(person), { force: true });
  }
}

/** All an answer brings, kept: the same done twice. */
async function keepAnswer(r: VouchAnswer, offered: AskedKey, person: string, o: AnswerKept): Promise<{ asked: AskedKey; you: YouGiven | null }> {
  const { keepVouched, keepXwingAnswered, keyAnswered } = await loadHolder();
  const { youOf } = await loadPerson();
  const asked = keyAnswered(r.vouched, offered);
  const you = youOf(r.you);
  const whose = (r.vouched as { id?: unknown } | null)?.id;
  // Where your settings are, first: a device stopped after its identity is here takes them as it starts, and founds none.
  // For an identity that is then not kept here, the note is dropped as it is read (youStore.ts, takeHanded).
  if (you && typeof whose === 'string') await o.handed(you, whose);
  try {
    await keepVouched(r.vouched, asked, person);
  } catch (e) {
    await o.unhanded().catch(() => undefined);
    throw e;
  }
  // Its X-Wing key as your identity named it in the same act (0755); none where it asked with none (named later).
  await keepXwingAnswered(r.xwing, asked, person).catch((e: Error) => o.log(`this device’s X-Wing key: ${e.message}`));
  // The key your settings are sealed with, as the holder has it (0205, 0454).
  if (you?.seal) await keepSealKey(you.seal, person);
  return { asked, you };
}

/**
 * An answer saved and not kept to its end (the device was stopped meanwhile), kept now, as it starts and before
 * anything of it opens: whether there was one. One that does not vouch for this device's key is dropped.
 */
export async function answerLeft(person: string, o: AnswerKept): Promise<boolean> {
  const text = await readIfThere(answerFile(person));
  if (text === null) return false;
  try {
    const saved = JSON.parse(text) as { r?: VouchAnswer; made?: unknown } | null;
    const { requestKey } = await loadHolder();
    const base = await requestKey(person);
    const made = keyFromSecret(saved?.made);
    const offered: AskedKey = made ? { ...base, key: made, pending: true } : base;
    await keepAnswer(saved?.r ?? {}, offered, person, o);
    o.log('this device was vouched for by your identity’s holder as it last stopped: what that brought is kept now (1037)');
    return true;
  } catch (e) {
    o.log(`an answer to this device’s request, left from before it stopped, was not kept: ${(e as Error).message}`);
    return false;
  } finally {
    await rm(answerFile(person), { force: true });
  }
}
