// A feature that reaches the network past the host (0417 §9): the platform's own fetch, which the host cannot see or
// check against declared hosts. kuraa-component check says it needs "network" all the same.
import { defineHost } from '@kuraa-writer/feature-kit/host';

export default defineHost({
  id: 'acme.past',
  workspace: () => {
    void globalThis.fetch('https://anywhere.example/');
    return {};
  },
});
