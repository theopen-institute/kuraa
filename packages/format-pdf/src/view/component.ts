// The format as a component (0333): its page half, the type, its view module and its look (its manifest's client
// module; its look its `styles`, 0428 §5: pdf.js's viewer stylesheet kept to the view, then the view's own).
import { defineFormat } from '@kuraa-writer/format-kit';
import { pdfFile } from '../index.js';
import { pdfView } from './index.js';
import VIEWER from './pdf-viewer.css?inline';
import OWN from './styles.css?inline';

export default defineFormat({ type: pdfFile, view: pdfView, styles: `${VIEWER}\n${OWN}` });
