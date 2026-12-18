// A Vue component imported by a module of feature-ui's (0766: the fields form's `mountHeaderForm`), as plain tsc reads
// it where the kits' declarations are made without Vue's compiler (dev/scripts/contract-types.mjs, for a kit other than
// feature-ui): a component. Vue's compiler (vue-tsc, the app's typecheck) reads the file itself.
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent;
  export default component;
}
