// Its page half: types from the host half's module (a type's import, and a type's re-export, reach nothing), a type
// from shapes.ts written inline (which a .ts file's build keeps as an import), and its panel.
import type { Mark } from './host.js';
import { type Shape } from './shapes.js';
import Panel from './Panel.vue';

export type { Mark as PageMark } from './host.js';

export const drawn: { mark: Mark; shape: Shape }[] = [];
export default Panel;
