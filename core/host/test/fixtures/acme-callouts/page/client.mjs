// The same kind of callout on its page part (0906), for the editor: the kit and format-pandoc's contract imported by
// name, the page's own copies (its import map), as a third party's build would leave them.
import { contribute, definePage } from '@kuraa-writer/page-kit';
import { CALLOUT_KINDS } from '@kuraa-writer/format-pandoc/contract';

const KINDS = { kinds: [{ name: 'claude', label: 'Claude', colour: '#c15f3c', icon: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M8 12h8' }]] }] };

export default definePage('acme.callouts', () => ({ contributes: [contribute(CALLOUT_KINDS, KINDS)] }));
