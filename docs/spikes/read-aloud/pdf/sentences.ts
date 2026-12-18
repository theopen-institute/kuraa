// Sentences of the speech text by Intl.Segmenter, where it goes wrong on academic text, and a small fix-up pass.
// tsx sentences.ts [file.pdf ...] [--show]
import { load, path, SAMPLES } from './load.ts';
import { speak } from './speech.ts';

const args = process.argv.slice(2);
const show = args.includes('--show');
const names = args.filter((a) => !a.startsWith('--'));

/** Abbreviations after which a sentence rarely ends: a break after one, before a word, is taken back. */
const NEVER_FINAL = /(?:^|[\s(])(?:e\.g\.|i\.e\.|cf\.|Cf\.|Fig\.|Figs\.|Eq\.|Eqs\.|Sec\.|Secs\.|Ch\.|Tab\.|Ref\.|Refs\.|No\.|Nos\.|Vol\.|pp\.|p\.|vs\.|resp\.|approx\.|ca\.|Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.|St\.|M\.|Mme\.|trad\.|éd\.|Ibid\.|ibid\.|op\.|cit\.|Id\.|z\.\s?B\.|z\.|bzw\.|vgl\.|Vgl\.|Nr\.)\s*$/;
/** An initial: a capital and a stop after a name or another initial ("Friedrich M.", "J. M.", "Voir H."), not after a word ("as A."). */
const INITIAL = /(?:^|\s)(?:\p{Lu}[\p{L}’'-]*|\p{Lu}\.)\s+\p{Lu}\.\s*$|^\s*\p{Lu}\.\s*$/u;
/** After "et al." a sentence may end; it is taken back only before a lowercase word, a year or a bracket. */
const ET_AL = /\bet al\.\s*$/;

export function sentences(text: string, locale: string, fix: boolean): { index: number; text: string }[] {
  const seg = new Intl.Segmenter(locale, { granularity: 'sentence' });
  const out: { index: number; text: string }[] = [];
  for (const s of seg.segment(text)) {
    const prev = out[out.length - 1];
    if (fix && prev && !prev.text.endsWith('\n')) {
      const next = s.segment.trimStart();
      if (NEVER_FINAL.test(prev.text.trimEnd()) || (INITIAL.test(prev.text.trimEnd()) && /^\p{Lu}/u.test(next)) || (ET_AL.test(prev.text.trimEnd()) && /^[\p{Ll}\d(\[]/u.test(next))) {
        prev.text += s.segment;
        continue;
      }
    }
    out.push({ index: s.index, text: s.segment });
  }
  return out;
}

const SUSPECT = /(?:\b(?:e\.g|i\.e|cf|Cf|Fig|Figs|Eq|Eqs|Sec|Tab|Ref|No|Vol|pp|p|vs|resp|approx|ca|Dr|Mr|Mrs|Ms|Prof|St|M|Mme|trad|éd|Ibid|ibid|op|cit|et al)\.|\b[A-Z]\.)\s*$/;

for (const name of names.length ? names : SAMPLES.filter((s) => !s.startsWith('scan'))) {
  const d = await load(path(name));
  const sp = speak(d);
  const locale = name.endsWith('-fr.pdf') ? 'fr' : 'en';
  for (const fix of [false, true]) {
    const ss = sentences(sp.text, locale, fix);
    // Suspect breaks: a sentence ending in an abbreviation or an initial (not at a paragraph's end).
    const suspect = ss.filter((s, i) => i < ss.length - 1 && !s.text.endsWith('\n') && SUSPECT.test(s.text.trimEnd()));
    const long = ss.filter((s) => s.text.length > 400);
    const lens = ss.map((s) => s.text.length).sort((a, b) => a - b);
    console.log(
      `${name} ${fix ? 'fixed  ' : 'Segmenter'}: ${ss.length} sentences, median ${lens[lens.length >> 1]} chars; breaks after an abbreviation/initial ${suspect.length}; longer than 400 chars ${long.length}`,
    );
    if (show) {
      for (const s of suspect.slice(0, 12)) {
        const i = ss.indexOf(s);
        console.log(`   …${JSON.stringify(s.text.trimEnd().slice(-40))} | ${JSON.stringify(ss[i + 1]!.text.slice(0, 30))}…`);
      }
      for (const s of long.slice(0, 3)) console.log(`   long: ${JSON.stringify(s.text.slice(0, 160))}…`);
    }
  }
}

// The traps, one by one.
const traps = [
  'As shown in Fig. 3, the model converges. See also Eq. 2 for details.',
  'Smith et al. (2020) found this. Jones et al. found the opposite.',
  'We use simple baselines, e.g. BERT and ELMo. They are strong.',
  'The effect was small, i.e. 0.5% on average. It vanished at 3.14 epochs.',
  'Prior work [12] shows this [3, 4]. A later study [15–17] disagrees.',
  'Results are in Sec. 4.2 and Table 3. The appendix has more.',
  'J. R. R. Tolkien wrote it. It sold well.',
  'This holds (cf. Rickert, 1913, p. 34). Next sentence.',
  'Voir H. Rickert, op. cit., p. 60-61. Il ajoute que…',
  'Die Werte, z. B. Wahrheit, gelten. Vgl. S. 12. Das ist alles.',
];
console.log('\ntraps (Segmenter | fixed):');
for (const t of traps) {
  const a = sentences(t, 'en', false).map((s) => s.text.trim());
  const b = sentences(t, 'en', true).map((s) => s.text.trim());
  console.log(`  ${a.length} | ${b.length}  ${JSON.stringify(a)}${a.length !== b.length ? '  →  ' + JSON.stringify(b) : ''}`);
}
