// The table build.mjs makes for components' host halves under Bare (host-halves.ts): each name a host half may import,
// the host's shared modules and Node's modules by both names, with what it is given for it (got when first asked for).
declare module 'kuraa:host-halves-table' {
  export const builtins: { readonly [name: string]: unknown };
}
