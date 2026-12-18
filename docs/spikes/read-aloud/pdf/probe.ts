// What each sample is: pages, text per page, tagged or not (MarkInfo, structure tree), ligatures, fonts.
// tsx probe.ts [file.pdf ...]
import { load, path, SAMPLES } from './load.ts';

const LIG = /[ﬀ-ﬆ]/g;
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : SAMPLES) {
  const d = await load(path(name), { struct: true });
  const chars = d.pages.map((p) => p.items.reduce((s, i) => s + i.str.length, 0));
  const tagged = d.pages.filter((p) => p.structTree && (p.structTree as any).children?.length).length;
  const ligs = (d.text.text.match(LIG) ?? []).length;
  const withMcid = d.pages.reduce((s, p) => s + p.mcid.filter(Boolean).length, 0);
  const items = d.pages.reduce((s, p) => s + p.items.length, 0);
  const pua = (d.text.text.match(/[-�]/g) ?? []).length;
  console.log(
    `${name}: ${d.pages.length} pages, ${items} items, ${d.text.text.length} chars; chars/page min ${Math.min(...chars)} max ${Math.max(...chars)};` +
      ` MarkInfo ${JSON.stringify(d.markInfo)}; pages with a structure tree ${tagged}; items in marked content with an id ${withMcid}/${items};` +
      ` ligature chars ${ligs}; private-use/replacement chars ${pua}; labels ${d.labels ? d.labels.slice(0, 4).join(',') + '…' : 'none'}`,
  );
  console.log('  fonts:', [...new Set(d.fonts.values())].slice(0, 12).join(' | '));
  const t = d.pages[0]!.structTree as any;
  if (t?.children?.length) {
    const show = (n: any, depth: number): string[] =>
      depth > 3 ? [] : [`${'  '.repeat(depth)}${n.role ?? n.type}${n.id ? ' ' + n.id : ''}`, ...(n.children ?? []).slice(0, 4).flatMap((c: any) => show(c, depth + 1))];
    console.log('  struct tree p1:\n' + show(t, 2).slice(0, 25).join('\n'));
  }
}
