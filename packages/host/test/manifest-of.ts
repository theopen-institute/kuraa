// A manifest for features a test defines (0403): what the host gives a feature is what its component's manifest names,
// so a test's feature that uses a service, provides or contributes to a point, requires another, or edits files has
// one, as a component's from elsewhere does.
type Points = { [point: string]: string };

/** The manifest of a component bringing these features, its points as given (each `major.minor`). */
export function manifestOf(features: string | string[], points: { requires?: Points; uses?: Points; provides?: Points; may?: string[]; hosts?: string[]; onByDefault?: boolean; label?: string; scope?: 'workspace' | 'person' | 'device' | null } = {}) {
  const ids = typeof features === 'string' ? [features] : features;
  return {
    id: ids[0]!,
    host: './host.js',
    brings: { features: ids },
    requires: { 'kuraa.host': '6.0', ...points.requires },
    ...(points.uses ? { uses: points.uses } : {}),
    ...(points.provides ? { provides: points.provides } : {}),
    ...(points.may ? { may: points.may } : {}),
    ...(points.hosts ? { hosts: points.hosts } : {}),
    // What people see of the feature is its manifest's (0417 §4): its name, and on by default, where the test's feature is.
    ...(points.label !== undefined ? { label: points.label } : {}),
    ...(points.onByDefault !== undefined ? { onByDefault: points.onByDefault } : {}),
    // Where it is switched on (0417 §10): a workspace's, where the test says none, as a test's feature is switched for the
    // workspace it tests (0591 reads a manifest saying none as a person's); `null`, none said.
    ...(points.scope !== null ? { scope: points.scope ?? 'workspace' } : {}),
  };
}
