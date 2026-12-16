// The format's host half (0196, step 7): its type, for the host to read, merge and keep its documents.
import { defineFormat } from '@kuraa-writer/format-kit';
import { lines } from './format.mjs';

export default defineFormat({ type: lines });
