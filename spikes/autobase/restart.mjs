// 0502: the owner begins settling again. The laptop and phone are the indexers (as 0502 no longer has it, to make
// settling stop); the laptop is lost; the phone drops it, and settling stops. The phone, the owner's, begins a new base:
// its first entry names the old one and how far it was settled, then every entry it holds of the old one in its order;
// it says so in the old base too. Bo's device, reading that word in the old base, moves: it checks that the new base
// begins with what was settled in the old as it has it, carries over what it made that the new one lacks, and writes on.
import { mkdirSync } from 'node:fs';
import { close, connect, device, rounds } from './base.mjs';

mkdirSync('/private/tmp/claude-502/s/034016229828/scratchpad/autobase', { recursive: true });
const entries = async (d) => {
  const out = [];
  for (let i = 0; i < d.base.view.length; i++) out.push(await d.base.view.get(i));
  return out;
};
const ops = (list) => list.filter((v) => v.op).map((v) => v.op);

const laptop = await device('r-laptop');
const phone = await device('r-phone', laptop.base.key);
const bo = await device('r-bo', laptop.base.key);
await laptop.base.append({ op: 'genesis' });
await laptop.base.append({ add: phone.key });
await laptop.base.append({ add: bo.key, indexer: false });
const lp = connect(laptop, phone);
const lb = connect(laptop, bo);
const pb = connect(phone, bo);
await rounds([laptop, phone, bo]);
await bo.base.append({ op: 'bo: grant cy' });
await rounds([laptop, phone, bo]);
const settledBefore = phone.base.view.signedLength;
console.log('settled, all together:', settledBefore, ops(await entries(phone)));

// The laptop lost; settling stops.
lp();
lb();
await phone.base.append({ remove: laptop.key });
await bo.base.append({ op: 'bo: grant dee (never settled in the old base)' });
await rounds([phone, bo], 10);
console.log('the laptop lost: settled', phone.base.view.signedLength, 'of', phone.base.view.length, '(stopped)');

// The owner's phone begins again.
const old = await entries(phone);
const signed = phone.base.view.signedLength;
const phone2 = await device('r-phone-new');
await phone2.base.append({ continues: phone.base.key.toString('hex'), settled: signed });
for (const v of old) if (v.op) await phone2.base.append(v);
await phone.base.append({ moved: phone2.base.key.toString('hex') });
await rounds([phone, bo]);

// Bo reads the word in the old base and moves.
const word = (await entries(bo)).find((v) => v.moved);
console.log('bo reads in the old base:', word ? `moved to ${word.moved.slice(0, 8)}…` : 'nothing');
const bo2 = await device('r-bo-new', Buffer.from(word.moved, 'hex'));
// Bo's new local log must be a writer in the new base: the phone adds it (as it would on Bo's asking).
await phone2.base.append({ add: bo2.key, indexer: false });
const nb = connect(phone2, bo2);
await rounds([phone2, bo2]);
const oldSettled = ops((await entries(bo)).slice(0, signed));
const newStart = ops((await entries(bo2)).slice(0, signed + 1)).slice(0, oldSettled.length);
console.log('the new base begins with what was settled:', JSON.stringify(oldSettled) === JSON.stringify(newStart));
// What Bo made that the new base lacks, carried over by Bo.
const have = new Set(ops(await entries(bo2)));
for (const v of await entries(bo)) if (v.op && !have.has(v.op)) await bo2.base.append(v);
await bo2.base.append({ op: 'bo: grant eve, in the new base' });
await rounds([phone2, bo2]);
console.log('new base, settled', phone2.base.view.signedLength, 'of', phone2.base.view.length, ops(await entries(phone2)));
nb();
pb();
await close([laptop, phone, bo, phone2, bo2]);
