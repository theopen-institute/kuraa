// One of Lucide's icons by its own module (editor/icons.ts, 0910), which Lucide gives no types of its own: its SVG's
// elements, as the set's `IconNode`. In the contracts' declarations too (tsconfig.contracts.json), as editor-contract
// reaches it.
declare module 'lucide/dist/esm/icons/*.mjs' {
  const icon: import('lucide').IconNode;
  export default icon;
}
