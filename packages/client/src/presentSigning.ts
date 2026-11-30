// Changes in flight (0174, step 2): signed in on a server, a change to the workspace the seat makes for this
// person waits for their present key's signature, which their passkey unlocks here. The page looks for one
// waiting only while it is asking the seat to change something (a request that is not a GET), not all the time.

let inFlight = 0;
const listeners = new Set<(n: number) => void>();

/** Tell `fn` how many changes are in flight now and as it changes. Returns how to stop. */
export function onChangesInFlight(fn: (n: number) => void): () => void {
  listeners.add(fn);
  fn(inFlight);
  return () => void listeners.delete(fn);
}

/** Count a request asking for a change while it runs. */
export async function inFlightWhile<T>(p: Promise<T>): Promise<T> {
  inFlight++;
  for (const l of listeners) l(inFlight);
  try {
    return await p;
  } finally {
    inFlight--;
    for (const l of listeners) l(inFlight);
  }
}
