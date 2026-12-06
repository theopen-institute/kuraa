// Kuraa's bundled faces, every face in every style (decision 0274): the development build's /faces.html. Each face is
// shown in its four styles with text from every part its files are split into (Latin, Latin Extended, Vietnamese,
// Greek, Cyrillic, IBM's Pi), so every file a face has is asked for; then each file is listed with whether it loaded.
// Not built into the app.
import '@kuraa-writer/client/style.css';
import { BUNDLED_FACES, BUNDLED_FONTS } from '@kuraa-writer/feature-kit/theme';

const STYLES = [
  { label: 'Regular', weight: '400', style: 'normal' },
  { label: 'Italic', weight: '400', style: 'italic' },
  { label: 'Bold', weight: '700', style: 'normal' },
  { label: 'Bold italic', weight: '700', style: 'italic' },
];

// A line from each part: Latin1 with figures and punctuation; Latin2 (Czech, Polish); Latin3 (Vietnamese); Greek
// (Plex Mono has none: the system's); Cyrillic; and Pi (arrows, fractions, box drawing).
const SAMPLES = [
  '“Typography,” she wrote — in 1,234 words — isn’t decoration… ¶ 0123456789 ½ & @ € ©',
  'Příliš žluťoučký kůň; Zażółć gęślą jaźń',
  'Tiếng Việt có dấu',
  'Ταχίστη αλώπηξ βαφής ψημένη γη, δρασκελίζει υπέρ νωθρού κυνός',
  'Съешь же ещё этих мягких французских булок, да выпей чаю',
  '→ ⇒ ∂ ∑ ⅓ ┌─┐ ░▒▓',
];

const main = document.getElementById('faces')!;
main.style.cssText = 'padding: 24px 32px; font: 14px system-ui, sans-serif; color: var(--text); background: var(--bg);';

const heading = (level: 'h1' | 'h2', text: string) => {
  const h = document.createElement(level);
  h.textContent = text;
  return h;
};

main.append(heading('h1', 'Kuraa’s bundled faces'));
for (const face of BUNDLED_FACES) {
  const family = face.family;
  main.append(heading('h2', `${face.label} (${family})`));
  for (const s of STYLES) {
    const block = document.createElement('section');
    block.style.cssText = `margin: 0 0 16px; font: ${s.style} ${s.weight} 18px/1.5 '${family}', monospace;`;
    const label = document.createElement('div');
    label.textContent = s.label;
    label.style.cssText = 'font: 12px system-ui, sans-serif; color: var(--muted);';
    block.append(label, ...SAMPLES.map((line) => Object.assign(document.createElement('div'), { textContent: line })));
    main.append(block);
  }
}

// Each file, once every one asked for has loaded or failed: a failure (a file missing or not a font) shown first.
const report = document.createElement('section');
report.setAttribute('data-testid', 'faces-report');
main.prepend(report);
await document.fonts.ready;
const faces = [...document.fonts].filter((f) => (BUNDLED_FONTS as readonly string[]).includes(f.family.replace(/^["']|["']$/g, '')));
const failed = faces.filter((f) => f.status === 'error');
const loaded = faces.filter((f) => f.status === 'loaded');
report.textContent = failed.length
  ? `${failed.length} of ${faces.length} files failed to load: ${failed.map((f) => `${f.family} ${f.weight} ${f.style} (${f.unicodeRange.slice(0, 20)}…)`).join('; ')}`
  : `${loaded.length} of ${faces.length} files loaded; none failed.`;
report.style.cssText = `padding: 8px 12px; margin: 0 0 16px; border-radius: 6px; background: ${failed.length ? 'var(--warn-soft)' : 'var(--accent-soft)'};`;
report.dataset.failed = String(failed.length);
report.dataset.loaded = String(loaded.length);
