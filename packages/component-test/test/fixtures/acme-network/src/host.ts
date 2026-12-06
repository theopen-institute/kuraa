// A feature that reaches the network through its part's fetch (0417 §9), with a host declared, and its manifest's
// "may" not saying "network": kuraa-component check says so, as the host would refuse it.
import { defineHost } from '@kuraa-writer/feature-kit/host';

/** A type of the platform's fetch: naming it there reaches nothing. */
type Fetch = typeof fetch;

export default defineHost({
  id: 'acme.network',
  workspace: (ctx) => {
    const f: Fetch = (input, init) => ctx.fetch(String(input), init);
    void f('https://api.example.org/');
    return {};
  },
});
