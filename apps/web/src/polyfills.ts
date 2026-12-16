// What the page's libraries call that Safari before 17.4 lacks (0845), filled in before anything loads: the page takes
// Safari 16.4 and later (public/unsupported.js says so below that), and these keep a PDF (pdf.js's legacy build, which
// leaves them to the page) and a book (foliate-js) opening there too. Each only where the browser has none of its own.
//
// - Promise.withResolvers, AbortSignal.any: pdf.js, its viewer and its worker's code (run on the page: no worker starts
//   here, index.html's worker-src);
// - Object.groupBy, Map.groupBy: foliate-js, reading an EPUB's metadata.
export {};

const P = Promise as PromiseConstructor & { withResolvers?: unknown };
if (typeof P.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value: function withResolvers<T>(this: PromiseConstructor) {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new this<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  });
}

const A = (typeof AbortSignal === 'undefined' ? undefined : AbortSignal) as (typeof AbortSignal & { any?: unknown }) | undefined;
if (A && typeof A.any !== 'function') {
  Object.defineProperty(AbortSignal, 'any', {
    configurable: true,
    writable: true,
    // Aborted as soon as any of them is, with its reason.
    value: function any(signals: Iterable<AbortSignal>): AbortSignal {
      const controller = new AbortController();
      const all = [...signals];
      const aborted = all.find((s) => s.aborted);
      if (aborted) {
        controller.abort(aborted.reason);
        return controller.signal;
      }
      const stop = new AbortController();
      for (const s of all) {
        s.addEventListener('abort', () => {
          controller.abort(s.reason);
          stop.abort();
        }, { once: true, signal: stop.signal });
      }
      return controller.signal;
    },
  });
}

type Key = string | number | symbol;
const O = Object as ObjectConstructor & { groupBy?: unknown };
if (typeof O.groupBy !== 'function') {
  Object.defineProperty(Object, 'groupBy', {
    configurable: true,
    writable: true,
    value: function groupBy<T>(items: Iterable<T>, key: (item: T, index: number) => Key): Partial<Record<Key, T[]>> {
      const groups: Partial<Record<Key, T[]>> = Object.create(null);
      let i = 0;
      for (const item of items) {
        const k = key(item, i++);
        const at = typeof k === 'symbol' ? k : String(k);
        (groups[at] ??= []).push(item);
      }
      return groups;
    },
  });
}

const M = Map as MapConstructor & { groupBy?: unknown };
if (typeof M.groupBy !== 'function') {
  Object.defineProperty(Map, 'groupBy', {
    configurable: true,
    writable: true,
    value: function groupBy<K, T>(items: Iterable<T>, key: (item: T, index: number) => K): Map<K, T[]> {
      const groups = new Map<K, T[]>();
      let i = 0;
      for (const item of items) {
        const k = key(item, i++);
        const group = groups.get(k);
        if (group) group.push(item);
        else groups.set(k, [item]);
      }
      return groups;
    },
  });
}
