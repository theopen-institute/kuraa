// The format as a component (0333): its page half, the type, its view module and its look (its manifest's client
// module; its look its `styles`, 0428 §5: the view's own). pdf.js's viewer stylesheet, kept to the view, comes with the
// view the first time a PDF is shown, as pdf.js does (./mount.ts, 0664).
import { defineFormat } from '@kuraa-writer/format-kit';
import { pdfFile } from '../index.js';
import { pdfView } from './index.js';
import OWN from './styles.css?inline';

export default defineFormat({ type: pdfFile, view: pdfView, styles: OWN });
