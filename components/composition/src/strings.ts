// Composition mode's words.
export const S = {
  label: 'Composition mode',
  menu: 'Composition mode',
  help: 'The page alone, full screen. Escape leaves it.',
  countLabel: 'Words',
  count: (words: number, target: number | null) => (target
    ? `${words.toLocaleString()} of ${target.toLocaleString()} words · ${Math.min(999, Math.round((words / target) * 100))}%`
    : `${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}`),
  typewriter: 'Typewriter scrolling',
  showCount: 'Word count and target',
  fade: 'Fade the other paragraphs',
};
