// The format as a component (0333): its page half, the type, its view module and its look (its manifest's client
// module; its view's look its `styles`, 0428 §5).
import { defineFormat } from '@kuraa-writer/format-kit';
import { webpageFile } from '../index.js';
import { webpageView } from './index.js';
import STYLES from './styles.css?inline';

export default defineFormat({ type: webpageFile, view: webpageView, styles: STYLES });
