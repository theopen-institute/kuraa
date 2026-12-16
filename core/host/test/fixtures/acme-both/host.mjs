// A package bringing a feature with a page half and a host half (0196) that gives an engine (0427 §6), each id its
// publisher's.
export default [
  { id: 'acme.both', contributes: [{ point: { id: 'kuraa.run.engines', version: 1 }, contribution: { id: 'acme.echo', label: 'Echo', handles: ['acme-echo'], open() { throw new Error('not run here'); } } }] },
];
