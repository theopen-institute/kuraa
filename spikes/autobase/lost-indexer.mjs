// 0502's first question: a person's laptop and phone are the indexers; the phone is lost. Does settling go on without
// it, once the laptop drops it?
import { mkdirSync } from 'node:fs';
import { close, connect, device, rounds, show } from './base.mjs';

mkdirSync(process.env.SPIKE_DIR ?? '/private/tmp/claude-502/s/034016229828/scratchpad/autobase', { recursive: true });

const laptop = await device('laptop');
const phone = await device('phone', laptop.base.key);

// The laptop makes the workspace and adds the phone as an indexer; they meet.
await laptop.base.append({ op: 'genesis' });
await laptop.base.append({ add: phone.key });
let apart = connect(laptop, phone);
await rounds([laptop, phone]);
await phone.base.append({ op: 'phone: grant ann' });
await rounds([laptop, phone]);
await show('both indexers, together', [laptop, phone]);

// Apart: each writes; neither settles alone (two indexers, both needed).
apart();
await laptop.base.append({ op: 'laptop: grant bob' });
await phone.base.append({ op: 'phone: grant cy' });
await rounds([laptop]);
await rounds([phone]);
await show('apart, each wrote one', [laptop, phone]);

// The phone is lost for good. The laptop drops it.
await laptop.base.append({ remove: phone.key });
await rounds([laptop]);
await laptop.base.append({ op: 'laptop: grant dee, after the drop' });
await rounds([laptop], 12);
await show('the laptop alone, the phone dropped', [laptop]);

// A new phone, added by the laptop alone: does settling need it too?
const phone2 = await device('phone2', laptop.base.key);
await laptop.base.append({ add: phone2.key });
apart = connect(laptop, phone2);
await rounds([laptop, phone2]);
await phone2.base.append({ op: 'phone2: grant eve' });
await rounds([laptop, phone2]);
await show('the laptop and a new phone', [laptop, phone2]);
apart();

// And the lost phone found again: what does it make of what was settled without it?
const back = connect(laptop, phone);
await rounds([laptop, phone]);
await show('the lost phone back', [laptop, phone]);
back();

await close([laptop, phone, phone2]);
