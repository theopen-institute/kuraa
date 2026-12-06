// Office documents as a component (0333): the shown type and its format service (the run component), as a package
// from elsewhere gives them (its manifest's host module).
import { defineFormat } from '@kuraa-writer/editor-kit';
import { officeFile } from './index.js';
import officeService from './component.js';

export default [defineFormat({ type: officeFile }), officeService];
