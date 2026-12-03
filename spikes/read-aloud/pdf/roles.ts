// The roles a tagged PDF's structure tree gives its text (P, H1, Table, Note, …), as paths, with how much text each
// holds. tsx roles.ts frontiers.pdf
import { load, path } from './load.ts';
import { structOrder } from './layout.ts';

const d = await load(path(process.argv[2]!), { struct: true });
const chars = new Map<string, number>();
const sample = new Map<string, string>();
for (const p of d.pages) {
  const s = structOrder(p);
  if (!s) continue;
  p.items.forEach((it, i) => {
    const id = p.mcid[i];
    const role = id ? (s.role.get(id) ?? ['(not in tree)']).slice(-2).join('/') : '(artifact)';
    chars.set(role, (chars.get(role) ?? 0) + it.str.length);
    if (!sample.has(role) && it.str.trim().length > 8) sample.set(role, it.str.slice(0, 50));
  });
}
for (const [r, n] of [...chars].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(7), r, JSON.stringify(sample.get(r) ?? ''));
