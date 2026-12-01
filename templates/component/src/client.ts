// The component's page half: a command (in the command list, ⇧⌘P, and wherever the app offers commands), and a line at
// the foot of a document's ⋯ menu. It imports the contract by name: the page gives it the page's own.
import { defineClientFeature } from '@kuraa/feature-kit/client';

export default defineClientFeature({
  id: 'example.hello',
  commands: [{ id: 'say-hello', label: 'Say hello', run: (ctx) => ctx.notify('Hello from a component.') }],
  documentFooter: () => ({ text: 'Hello from a component', testid: 'example-hello' }),
});
