// What the heuristic pass leaves out and joins, a check of the map both ways, and examples of it.
// tsx report.ts [file.pdf ...] [--kinds] [--hyphens] [--text=N] [--examples]
import { load, path, SAMPLES } from './load.ts';
import { classify, speak, toSource, toSpeech, hit, wordAt, type Kind } from './speech.ts';
import { pageAt } from '../../../contracts/feature-ui/src/pdfText.ts';

const args = process.argv.slice(2);
const names = args.filter((a) => !a.startsWith('--'));
const flag = (f: string) => args.some((a) => a === f || a.startsWith(f + '='));
const val = (f: string) => args.find((a) => a.startsWith(f + '='))?.split('=')[1];
const cut = (s: string, n = 70) => JSON.stringify(s.length > n ? s.slice(0, n) + '…' : s);

for (const name of names.length ? names : SAMPLES) {
  const d = await load(path(name), { struct: true });
  const sp = speak(d, { equationWord: 'equation' });
  const counts = new Map<Kind, number>();
  for (const l of sp.lines) counts.set(l.kind, (counts.get(l.kind) ?? 0) + 1);
  const joined = sp.hyphens.filter((h) => h.joined).length;
  console.log(`\n== ${name}: ${sp.lines.length} lines: ${[...counts].map(([k, n]) => `${k} ${n}`).join(', ')}`);
  console.log(`   speech ${sp.text.length} chars of ${d.text.text.length} (${((100 * sp.text.length) / d.text.text.length).toFixed(0)}%); ${sp.runs.length} runs; line-end hyphens ${sp.hyphens.length}, joined ${joined}, kept ${sp.hyphens.length - joined}`);

  // Tagged: running heads by the heuristic against the PDF's own artifacts.
  if (d.pages.some((p) => (p.structTree as any)?.children?.length)) {
    const byTags = classify(d, { useTags: true });
    const byGuess = classify(d, { useTags: false });
    let tp = 0, fp = 0, fn = 0;
    byTags.forEach((l, i) => {
      const t = l.kind === 'header-footer';
      const g = byGuess[i]!.kind === 'header-footer';
      if (t && g) tp++;
      else if (g) fp++;
      else if (t) fn++;
    });
    console.log(`   running heads/feet, heuristic vs tags' artifacts: agree ${tp}, heuristic only ${fp}, tags only ${fn}`);
    if (flag('--kinds'))
      byTags.forEach((l, i) => {
        const g = byGuess[i]!.kind === 'header-footer';
        if ((l.kind === 'header-footer') !== g) console.log(`     ${g ? 'heuristic only' : 'tags only'} p${l.page} ${cut(l.text, 60)}`);
      });
  }

  // The map: every run read from the source is the source's own text there; and back again.
  let bad = 0, roundTrip = 0, checked = 0;
  for (const r of sp.runs) {
    if (r.on !== r.n) continue;
    if (sp.text.slice(r.s, r.s + r.n) !== d.text.text.slice(r.o, r.o + r.n)) bad++;
    for (let k = 0; k < r.n; k += 7) {
      checked++;
      if (toSpeech(sp, r.o + k) !== r.s + k) roundTrip++;
    }
  }
  console.log(`   map: ${bad} runs whose text differs from the source; ${roundTrip}/${checked} source→speech round trips off`);

  if (flag('--kinds')) {
    for (const k of ['header-footer', 'footnote', 'figure-text', 'table', 'caption', 'equation', 'heading', 'references', 'rotated'] as Kind[]) {
      const ls = sp.lines.filter((l) => l.kind === k);
      if (!ls.length) continue;
      const step = Math.max(1, Math.floor(ls.length / 8));
      console.log(`   ${k} (${ls.length}): ` + ls.filter((_, i) => i % step === 0).slice(0, 8).map((l) => `p${l.page} ${cut(l.text, 45)}`).join(' | '));
    }
  }
  if (flag('--hyphens')) console.log('   hyphens: ' + sp.hyphens.map((h) => `${h.left}-${h.right}${h.joined ? '→' + h.left + h.right : ' (kept)'}`).join(', '));
  if (flag('--text')) {
    const n = Number(val('--text') ?? 2);
    const start = toSpeech(sp, d.text.pages[n - 1]!.start);
    console.log(`   speech from page ${n}:\n` + sp.text.slice(start, start + 2500).replace(/^/gm, '   | '));
  }
  if (flag('--examples')) {
    // Words being spoken → where they are in the PDF's text, and that text.
    const seg = new Intl.Segmenter('en', { granularity: 'word' });
    const words = [...seg.segment(sp.text)].filter((w) => w.isWordLike);
    for (const f of [0.1, 0.3, 0.5, 0.7]) {
      const w = words[Math.floor(words.length * f)]!;
      const places = toSource(sp, w.index, w.index + w.segment.length);
      console.log(`   speech word ${cut(w.segment)} @${w.index} → ` + places.map((p) => `page ${pageAt(d.text, p.from)} [${p.from}, ${p.to}) ${cut(d.text.text.slice(p.from, p.to))}`).join(' + '));
    }
    // Words broken over two lines (joined again, and a compound kept): each one passage of the PDF's text.
    for (const h of [sp.hyphens.find((x) => x.joined && x.page > 1), sp.hyphens.find((x) => !x.joined && x.page > 1)]) {
      if (!h) continue;
      const word = h.joined ? h.left + h.right : `${h.left}-${h.right}`;
      const from = toSpeech(sp, d.text.pages[h.page - 1]!.start);
      const at = sp.text.indexOf(word, from);
      if (at < 0) continue;
      const places = toSource(sp, at, at + word.length);
      console.log(`   speech word ${cut(word)} @${at} (broken over lines) → ` + places.map((p) => `page ${pageAt(d.text, p.from)} [${p.from}, ${p.to}) ${cut(d.text.text.slice(p.from, p.to))}`).join(' + '));
    }
    // A sentence → its passages.
    const sents = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(sp.text)];
    const s = sents[Math.floor(sents.length * 0.4)]!;
    const sp2 = toSource(sp, s.index, s.index + s.segment.trimEnd().length);
    console.log(`   speech sentence ${cut(s.segment, 80)} → ${sp2.map((p) => `[${p.from}, ${p.to}) p${pageAt(d.text, p.from)}`).join(' + ')}`);
    // Clicks on a page → nearest item → speech offset → word.
    const page = d.pages[Math.min(2, d.pages.length) - 1]!;
    for (const [fx, fy] of [[0.25, 0.6], [0.75, 0.4], [0.5, 0.97], [0.3, 0.12]] as const) {
      const x = page.x0 + page.width * fx;
      const y = page.y0 + page.height * fy;
      const h = hit(d, page.n, x, y);
      if (!h) continue;
      const s = toSpeech(sp, h.offset);
      const w = wordAt(sp, s);
      console.log(
        `   click p${page.n} (${x.toFixed(0)}, ${y.toFixed(0)}) → item ${h.item.index} ${cut(h.item.str, 30)} char ${h.char} → offset ${h.offset}` +
          ` → speech ${s} word ${cut(sp.text.slice(w.start, w.end))} then ${cut(sp.text.slice(w.end, w.end + 40))}`,
      );
    }
  }
}
