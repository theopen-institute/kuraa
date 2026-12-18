// Lines that start like a caption ("Figure 2:", "Table 3."), what the pass called them, and the line after.
// tsx captions.ts bert.pdf ...
import { load, path } from './load.ts';
import { speak } from './speech.ts';

for (const f of process.argv.slice(2)) {
  const sp = speak(await load(path(f)));
  sp.lines.forEach((l, i) => {
    if (/^(Figure|Fig\.?|FIGURE|Table|TABLE)\s*\d/.test(l.text))
      console.log(f, 'p' + l.page, l.kind, JSON.stringify(l.text.slice(0, 60)), '| next:', sp.lines[i + 1]?.kind, JSON.stringify(sp.lines[i + 1]?.text.slice(0, 50)));
  });
}
