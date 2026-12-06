// The editor as a page part (0423 step 2): until it is a component of its own (step 4), its context is made by the
// client, as a page part's is (features.ts' pageContext), from this, its manifest as its component will say it: the
// core's services it uses (its documents' rooms, what their formats do in it, the blocks drawn in it, their runners, the
// device's spell checker), the shell's point it contributes to (its document tab, `shell.tabs`: 0423 step 3), its own
// points (`editor.plugins`, the bands over and under the title, which it reads from the components in use), and what it
// may do (open documents live, say a note about the document).
import { POINTS, type FeatureStatus } from '@kuraa-writer/feature-kit/client';

/** The editor's feature, as its page part's context names it. */
export const EDITOR_PART = Object.freeze({ id: 'editor' });

/** How the editor stands, as its manifest will say (step 4): on, its points named, what it may do. */
export const EDITOR_STATUS: FeatureStatus = Object.freeze({
  id: EDITOR_PART.id,
  label: 'Editor',
  description: 'Edits text documents, live with everyone in them.',
  on: true,
  host: false,
  workspace: true,
  settings: {},
  mayChange: false,
  companions: [],
  me: null,
  points: {
    requires: { 'kuraa.page': POINTS['kuraa.page'], 'shell.tabs': POINTS['shell.tabs'] },
    uses: {
      'kuraa.rooms': POINTS['kuraa.rooms'],
      'kuraa.formats': POINTS['kuraa.formats'],
      'kuraa.blocks': POINTS['kuraa.blocks'],
      'kuraa.code': POINTS['kuraa.code'],
      'platform.spelling': POINTS['platform.spelling'],
    },
    provides: { 'editor.plugins': POINTS['editor.plugins'], 'editor.overTitle': POINTS['editor.overTitle'], 'editor.underTitle': POINTS['editor.underTitle'] },
    may: ['workspace.live', 'notify'],
  },
});
