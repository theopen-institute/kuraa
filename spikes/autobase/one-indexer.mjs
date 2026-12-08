// 0502's first question, the other way round: the laptop the one indexer, the phone a writer only. Does the laptop
// settle alone, the phone's changes once they meet, and is losing the phone harmless?
import { mkdirSync } from 'node:fs';
import { close, connect, device, rounds, show } from './base.mjs';

mkdirSync(process.env.SPIKE_DIR ?? '/private/tmp/claude-502/s/034016229828/scratchpad/autobase', { recursive: true });

const laptop = await device('c-laptop');
const phone = await device('c-phone', laptop.base.key);
await laptop.base.append({ op: 'genesis' });
await laptop.base.append({ add: phone.key, indexer: false });
let apart = connect(laptop, phone);
await rounds([laptop, phone]);
apart();
await laptop.base.append({ op: 'laptop: grant bob' });
await rounds([laptop]);
await phone.base.append({ op: 'phone: grant cy' });
await rounds([phone]);
await show('(c) apart: the laptop settles alone; the phone cannot', [laptop, phone]);
apart = connect(laptop, phone);
await rounds([laptop, phone]);
await show('(c) together again: the phone\'s change settled by the laptop', [laptop, phone]);
apart();
await laptop.base.append({ remove: phone.key });
await laptop.base.append({ op: 'laptop: grant dee, phone dropped' });
await rounds([laptop]);
await show('(c) the phone lost and dropped', [laptop]);
await close([laptop, phone]);
