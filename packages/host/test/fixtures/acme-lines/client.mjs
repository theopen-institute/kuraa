// The format's page half (0196, step 7): its type, as the host has it, and its editor module.
import { defineFormat } from '@kuraa-writer/format-kit';
import { lines } from './format.mjs';

export default defineFormat({ type: lines, editor: { label: 'Lines', description: 'One item a line.' } });
