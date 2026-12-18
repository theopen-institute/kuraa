// A component from a package that adds a kind of callout (0906): format-pandoc's point `format-pandoc.callouts`, on its
// host part for renders, as `contribute(CALLOUT_KINDS, …)` would make it (a third party's build of it, which imports
// nothing here).
export const KINDS = { kinds: [{ name: 'claude', label: 'Claude', colour: '#c15f3c', icon: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M8 12h8' }]] }] };

export default { id: 'acme.callouts', contributes: [{ point: { id: 'format-pandoc.callouts', version: 1 }, contribution: KINDS }] };
