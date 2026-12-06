// Office documents as a component (0333): the page half, the type, its view module (its manifest's client module)
// and its look (0426 step 6).
import { defineFormat } from '@kuraa-writer/format-kit';
import { officeFile } from '../index.js';
import { officeView } from './index.js';
import STYLES from './styles.css?inline';

export default defineFormat({ type: officeFile, view: officeView, styles: STYLES });
