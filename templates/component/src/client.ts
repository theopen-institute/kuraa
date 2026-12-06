// The component's page part (0417 §3): a command (in the command list, ⇧⌘P, and wherever the app offers commands), and
// a line at the foot of a document's ⋯ menu, both contributed to the shell's menus. It imports the contract by name:
// the page gives it the page's own.
import { contribute, definePage, SHELL_MENUS } from '@kuraa-writer/feature-kit/client';

export default definePage('example.hello', (ctx) => ({
  contributes: [
    contribute(SHELL_MENUS, {
      group: 'Hello',
      commands: [{ id: 'say-hello', label: 'Say hello', run: () => ctx.notify('Hello from a component.') }],
      documentMenu: () => [{ note: 'Hello from a component', testid: 'example-hello' }],
    }),
  ],
}));
