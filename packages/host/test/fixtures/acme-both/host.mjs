// A package bringing two kinds (0196): a feature's host half and a run component, each id its publisher's.
export default [
  { apiVersion: 2, apiMinor: 0, id: 'acme.both', label: 'Both' },
  { apiVersion: 2, apiMinor: 0, name: 'acme-tools', engines: [{ id: 'acme.echo', label: 'Echo', handles: ['acme-echo'], open() { throw new Error('not run here'); } }] },
];
