// A module the page half imports with every member a type written inline (`import { type Shape }`): in a .ts file the
// repository's verbatimModuleSyntax keeps that import as `import {} from './shapes.js'`, so it still reaches this file.

/** A mark's shape. */
export interface Shape {
  kind: 'underline' | 'box';
}
