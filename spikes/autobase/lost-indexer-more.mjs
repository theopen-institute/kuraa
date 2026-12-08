// 0504's first question, further: (a) two indexers, one lost, many rounds: does the laptop ever settle alone?
// (b) three indexers (laptop, phone, tablet), the phone lost: do the other two settle, drop it, and add a new one?
import { mkdirSync } from 'node:fs';
import { close, connect, device, rounds, show } from './base.mjs';

mkdirSync(process.env.SPIKE_DIR ?? '/private/tmp/claude-502/s/034016229828/scratchpad/autobase', { recursive: true });

{
  const laptop = await device('a-laptop');
  const phone = await device('a-phone', laptop.base.key);
  await laptop.base.append({ op: 'genesis' });
  await laptop.base.append({ add: phone.key });
  const apart = connect(laptop, phone);
  await rounds([laptop, phone]);
  apart();
  await show('(a) two indexers, settled together, then apart', [laptop]);
  await laptop.base.append({ remove: phone.key });
  for (let i = 0; i < 5; i++) {
    await laptop.base.append({ op: `laptop alone ${i}` });
    await rounds([laptop], 10);
  }
  await show('(a) the laptop alone, phone dropped, 50 rounds', [laptop]);
  await close([laptop, phone]);
}

{
  const laptop = await device('b-laptop');
  const phone = await device('b-phone', laptop.base.key);
  const tablet = await device('b-tablet', laptop.base.key);
  await laptop.base.append({ op: 'genesis' });
  await laptop.base.append({ add: phone.key });
  await laptop.base.append({ add: tablet.key });
  const lp = connect(laptop, phone);
  const lt = connect(laptop, tablet);
  const pt = connect(phone, tablet);
  await rounds([laptop, phone, tablet], 12);
  await show('(b) three indexers, together', [laptop, phone, tablet]);
  lp();
  pt();
  await laptop.base.append({ op: 'laptop: grant bob, phone away' });
  await rounds([laptop, tablet], 12);
  await show('(b) the phone away: laptop and tablet', [laptop, tablet]);
  await laptop.base.append({ remove: phone.key });
  await laptop.base.append({ op: 'laptop: grant cy, phone dropped' });
  await rounds([laptop, tablet], 12);
  const phone2 = await device('b-phone2', laptop.base.key);
  await laptop.base.append({ add: phone2.key });
  const l2 = connect(laptop, phone2);
  const t2 = connect(tablet, phone2);
  await rounds([laptop, tablet, phone2], 12);
  await show('(b) the phone dropped, a new phone added', [laptop, tablet, phone2]);
  lt();
  l2();
  t2();
  await close([laptop, phone, tablet, phone2]);
}
