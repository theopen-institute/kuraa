// What every Vite build in the repository does to stylesheets as it builds them: the app's (apps/web, the desktop's,
// the phones'), a component's by the template's build (dev/tools/component-template/build.mjs, as the sealed test builds Kuraa's
// own), the tests'. Vite finds this file from each build's folder up to the repository's. A component from elsewhere,
// built in its own repository, never reads it.
//
// - KaTeX's stylesheet scoped to the editor's typeset math (0426 §3, 0523): text-editor's build/katexStyles.mjs.
import { katexScoped } from './components/text-editor/build/katexStyles.mjs';

export default { plugins: [katexScoped()] };
