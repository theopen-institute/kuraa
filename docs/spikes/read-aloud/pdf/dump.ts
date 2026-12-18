// A page's items as pdf.js gives them, in order, with their places. tsx dump.ts bert.pdf 2 [from] [to]
import { load, path } from './load.ts';

const [name, pg, from, to] = process.argv.slice(2);
const d = await load(name!.includes('/') ? name! : path(name!));
const p = d.pages[Number(pg) - 1]!;
console.log('page', p.width, p.height);
for (const it of p.items.slice(Number(from ?? 0), Number(to ?? 80)))
  console.log(it.index, it.x.toFixed(1), it.y.toFixed(1), it.w.toFixed(1), it.h.toFixed(1), it.font, it.hasEOL ? 'EOL' : '', JSON.stringify(it.str));
