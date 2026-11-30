// A component's ProseMirror plugin, guarded (0183): a plugin that throws in its state,
// its props, its view or its node views would otherwise throw on every transaction of
// the editor it is in, remote changes among them, and a feature's editor half is in
// every document. Guarded, its first failure is said once, with whose plugin it is,
// and from then on it does nothing: the document goes on being edited and synced
// without it.
import { Plugin, type PluginSpec } from 'prosemirror-state';

type Fn = (...args: unknown[]) => unknown;

/** Every function of an object a node view gives, guarded, through a proxy (its `dom` and the rest as they are). */
function guardedObject<T extends object>(obj: T, call: (where: string, fn: Fn, self: unknown, args: unknown[], fallback: unknown) => unknown, where: string): T {
  return new Proxy(obj, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver) as unknown;
      if (typeof v !== 'function') return v;
      return (...args: unknown[]) => call(`${where}.${String(prop)}`, v as Fn, target, args, undefined);
    },
  });
}

/**
 * The plugin, its every function guarded: `failed` is told of the first failure,
 * and the plugin then does nothing (its props say nothing, its state stays as it
 * was, its transactions pass). Its key stays its own, so `plugin.getState(state)`
 * and a PluginKey's `getState` still find its state.
 */
export function guardPlugin(plugin: Plugin, failed: (error: unknown, where: string) => void): Plugin {
  let broken = false;
  const call = (where: string, fn: Fn, self: unknown, args: unknown[], fallback: unknown): unknown => {
    if (broken) return fallback;
    try {
      return fn.apply(self, args);
    } catch (e) {
      broken = true;
      try {
        failed(e, where);
      } catch { /* said nothing */ }
      return fallback;
    }
  };
  const wrap = (where: string, fn: Fn, fallback: (args: unknown[]) => unknown = () => undefined) =>
    function (this: unknown, ...args: unknown[]) {
      return call(where, fn, this, args, fallback(args));
    };
  const spec = plugin.spec as PluginSpec<unknown>;
  const out: PluginSpec<unknown> = { ...spec };

  if (spec.state) {
    const { init, apply } = spec.state;
    out.state = {
      ...spec.state,
      init: wrap('state.init', init as Fn),
      // Failed: its state stays as it was.
      apply: wrap('state.apply', apply as Fn, (args) => args[1]),
    };
  }

  if (spec.props) {
    const props: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(spec.props as Record<string, unknown>)) {
      if (typeof value === 'function') props[name] = wrap(`props.${name}`, value as Fn);
      else if ((name === 'nodeViews' || name === 'markViews' || name === 'handleDOMEvents') && value && typeof value === 'object') {
        const each: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          if (typeof v !== 'function') each[k] = v;
          // A node view that cannot be made is none: the node is drawn as its schema draws it.
          else if (name === 'handleDOMEvents') each[k] = wrap(`props.handleDOMEvents.${k}`, v as Fn);
          else each[k] = function (this: unknown, ...args: unknown[]) {
            const made = call(`props.${name}.${k}`, v as Fn, this, args, undefined);
            return made && typeof made === 'object' ? guardedObject(made, call, `props.${name}.${k}`) : undefined;
          };
        }
        props[name] = each;
      } else props[name] = value;
    }
    out.props = props as PluginSpec<unknown>['props'];
  }

  if (spec.view) {
    const view = spec.view;
    out.view = (editorView) => {
      const made = call('view', view as Fn, undefined, [editorView], undefined) as { update?: Fn; destroy?: Fn } | undefined;
      if (!made) return {};
      return {
        update: made.update && ((...args: unknown[]) => void call('view.update', made.update!, made, args, undefined)),
        // Taken down even once failed: what it set up is undone.
        destroy: made.destroy && (() => {
          try {
            made.destroy!.call(made);
          } catch (e) {
            if (!broken) failed(e, 'view.destroy');
            broken = true;
          }
        }),
      };
    };
  }

  if (spec.filterTransaction) out.filterTransaction = wrap('filterTransaction', spec.filterTransaction as Fn, () => true) as PluginSpec<unknown>['filterTransaction'];
  if (spec.appendTransaction) out.appendTransaction = wrap('appendTransaction', spec.appendTransaction as Fn) as PluginSpec<unknown>['appendTransaction'];

  const guarded = new Plugin(out);
  // Its own key, so that its state is found by the plugin it was (`plugin.getState`), as by a PluginKey.
  // (`key` is ProseMirror's own field, not in its types.)
  (guarded as unknown as { key: string }).key = (plugin as unknown as { key: string }).key;
  return guarded;
}
