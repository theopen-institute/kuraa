// Office documents as a component (0332): the page half, the type and its view module (its manifest's client module).
import { defineFormat } from '@kuraa/editor-kit';
import { officeFile } from '../index.js';
import { officeView } from './index.js';

export default defineFormat({ type: officeFile, view: officeView });
