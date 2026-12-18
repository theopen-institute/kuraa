// Lines picked at random (seeded) from those read and those left out, with what the pass called them, for judging
// by hand. tsx audit.ts bert.pdf [n]
import { load, path } from './load.ts';
import { speak } from './speech.ts';

const [name, count] = process.argv.slice(2);
const n = Number(count ?? 25);
const d = await load(path(name!), { struct: true });
const sp = speak(d);
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(xs: T[], k: number) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.slice(0, k);
};
const read = sp.lines.filter((l) => l.kind === 'body' || l.kind === 'heading');
const left = sp.lines.filter((l) => !(l.kind === 'body' || l.kind === 'heading'));
console.log(`${name}: read ${read.length}, left out ${left.length}`);
console.log('-- read:');
for (const l of pick(read, n).sort((a, b) => a.page - b.page || b.y - a.y)) console.log(`  p${l.page} ${l.kind.padEnd(8)} ${JSON.stringify(l.text.slice(0, 90))}`);
console.log('-- left out:');
for (const l of pick(left, n).sort((a, b) => a.page - b.page || b.y - a.y)) console.log(`  p${l.page} ${l.kind.padEnd(13)} ${JSON.stringify(l.text.slice(0, 90))}`);
