// The format as a component (0333): its page half, the type, its view module and its look (its manifest's client
// module; its view's look its `styles`, 0428 §5).
import { defineFormat } from '@kuraa-writer/format-kit';
import { imageFile } from '../index.js';
import { imageView } from './index.js';
import STYLES from './styles.css?inline';

export default defineFormat({ type: imageFile, view: imageView, styles: STYLES });
