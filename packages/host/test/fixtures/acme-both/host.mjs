// A package bringing two kinds (0196): a feature's host half and a run component, each id its publisher's.
export default [
  { id: 'acme.both', label: 'Both' },
  { name: 'acme-tools', engines: [{ id: 'acme.echo', label: 'Echo', handles: ['acme-echo'], open() { throw new Error('not run here'); } }] },
];
