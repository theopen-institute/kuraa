// The format as a component (0332): its page half, the type and its view module (its manifest's client module).
import { defineFormat } from '@kuraa/editor-kit';
import { imageFile } from '../index.js';
import { imageView } from './index.js';

export default defineFormat({ type: imageFile, view: imageView });
