// The answer to this device's request to be yours, saved before any of it is kept (docs/decisions/1040): the vouch for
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
import { loadHolder, loadPerson, loadPersonKey, type AskedKey, type YouSource } from './peers/index.js';

/** What the one keeping your identity answers a device's request with. */
export interface VouchAnswer {
  vouched?: unknown;
  xwing?: unknown;
  /** Your own sealing key as your identity named it (1041), where a server keeps the identity and named one. */
  personKey?: unknown;
  you?: unknown;
}

const answerFile = (person: string): string => join(dirname(person), 'vouch-answer.json');

/** What keeping an answer is given: where the note of your settings' place is written, and the log. */
export interface AnswerKept {
  handed(you: YouSource, person: string): Promise<void>;
  /** That note taken back: the answer was not kept. */
  unhanded(): Promise<void>;
  log(message: string): void;
}

/**
 * The answer saved (answerFile), with the key made for the request where it asked with one (its secret is nowhere else
 * until the vouch is kept), then kept (keepAnswer), then let go of. What it came to: the key it is for, and your
 * settings' place where it gave one.
 */
export async function takeAnswer(r: VouchAnswer, offered: AskedKey, here: string, o: AnswerKept): Promise<{ asked: AskedKey; you: YouSource | null }> {
  // The file the request was made for, pinned then (0479): the answer comes later, to that person's keys.
  const person = offered.file ?? here;
  const { readPerson } = await loadPerson();
  // Whose identity was here as it asked: one left from before another signed in here is not kept (answerLeft).
  const was = (await readPerson(person))?.id ?? null;
  await writePrivate(answerFile(person), JSON.stringify({ r, was, ...(offered.pending ? { made: offered.key.secretKey.toString('hex') } : {}) }));
  const kept = await keepAnswer(r, offered, person, o).catch(async (e: Error) => {
    // Not for this device to keep: nothing to do again. Not kept just now (the key store locked, as on a phone started
    // in the background; the disk full): left on the disk, and kept as the device next starts.
    if (await notToKeep(e)) await rm(answerFile(person), { force: true });
    throw e;
  });
  await rm(answerFile(person), { force: true });
  return kept;
}

/** Whether keeping an answer failed for a reason that will not change (holder.ts, AnswerNotKept). */
async function notToKeep(e: unknown): Promise<boolean> {
  return e instanceof (await loadHolder()).AnswerNotKept;
}

/** All an answer brings, kept: the same done twice. */
async function keepAnswer(r: VouchAnswer, offered: AskedKey, person: string, o: AnswerKept): Promise<{ asked: AskedKey; you: YouSource | null }> {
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
  // Your own sealing key as the server keeping your identity named it (1041): the one this device offered, kept, where it is that one.
  const kept = r.personKey !== undefined ? await (await loadPerson()).readPerson(person) : null;
  if (kept) await (await loadPersonKey()).keepPersonKeyAnswered(r.personKey, kept.events, person).catch((e: Error) => o.log(`your own key: ${e.message}`));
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
  const drop = () => rm(answerFile(person), { force: true });
  let saved: { r?: VouchAnswer; made?: unknown; was?: unknown } | null;
  try {
    saved = JSON.parse(text) as typeof saved;
  } catch {
    await drop();
    return false;
  }
  try {
    const { requestKey } = await loadHolder();
    const { readPerson } = await loadPerson();
    // Asked while another identity was here than is now (someone signed in here since): not this one's to keep. The
    // identity it vouches as, here already, is the same answer kept as far as its last write.
    const now = (await readPerson(person))?.id ?? null;
    const whose = (saved?.r?.vouched as { id?: unknown } | null)?.id;
    if (saved?.was !== undefined && now !== saved.was && now !== whose) {
      await drop();
      return false;
    }
    const base = await requestKey(person);
    const made = keyFromSecret(saved?.made);
    const offered: AskedKey = made ? { ...base, key: made, pending: true } : base;
    await keepAnswer(saved?.r ?? {}, offered, person, o);
    await drop();
    o.log('this device was vouched for by your identity’s holder as it last stopped: what that brought is kept now (1040)');
    return true;
  } catch (e) {
    const gone = await notToKeep(e);
    if (gone) await drop();
    o.log(`an answer to this device’s request, left from before it stopped, was not kept${gone ? '' : ' yet (it is tried again as this device next starts)'}: ${(e as Error).message}`);
    return false;
  }
}
