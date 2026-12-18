// The example's host module, as its manifest names it ("host" in package.json): both features it brings, marks and the
// component built on it (mark-lengths), each defined in ./index.
import { markLengthsFeature, marksFeature } from './index.js';

export default [marksFeature, markLengthsFeature];
