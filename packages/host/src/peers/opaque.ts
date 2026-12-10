// OPAQUE's steps (@serenity-kit/opaque), for pairing words (0171) and for vaults a server cannot open (0620). The
// library is WebAssembly, which an iPhone's host has none of (Bare, V8 without a JIT): there its steps run in the app's
// render page (0300), whose WebKit compiles it, by a runner the host is given. The steps are the same either way.
import type * as Opaque from '@serenity-kit/opaque';
import type { OpaqueStep } from '@kuraa-writer/kernel/render-wire';

/** Runs one of OPAQUE's steps, as `side.function` of @serenity-kit/opaque: here, or where WebAssembly runs. */
export type OpaqueRunner = (step: OpaqueStep, input: unknown) => Promise<unknown>;

/** OPAQUE's steps run here: the module loaded only when first asked for, so a host without WebAssembly never loads it. */
export const localOpaque: OpaqueRunner = async (step, input) => {
  const lib = await import('@serenity-kit/opaque');
  await lib.ready;
  const [side, fn] = step.split('.') as ['server' | 'client', string];
  return (lib[side] as unknown as Record<string, (i: unknown) => unknown>)[fn]!(input);
};

/** OPAQUE's steps as the exchange uses them, typed, run by `run`. */
export function opaqueSteps(run: OpaqueRunner = localOpaque) {
  type S = typeof Opaque.server;
  type C = typeof Opaque.client;
  const step = <F extends (input: never) => unknown>(name: OpaqueStep) => (input: Parameters<F>[0]) => run(name, input) as Promise<ReturnType<F>>;
  return {
    createSetup: () => run('server.createSetup', undefined) as Promise<string>,
    createRegistrationResponse: step<S['createRegistrationResponse']>('server.createRegistrationResponse'),
    serverStartLogin: step<S['startLogin']>('server.startLogin'),
    serverFinishLogin: step<S['finishLogin']>('server.finishLogin'),
    startRegistration: step<C['startRegistration']>('client.startRegistration'),
    finishRegistration: step<C['finishRegistration']>('client.finishRegistration'),
    clientStartLogin: step<C['startLogin']>('client.startLogin'),
    clientFinishLogin: step<C['finishLogin']>('client.finishLogin'),
  };
}

