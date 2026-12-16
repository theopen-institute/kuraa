// Features that run code (0427 §6), for tests: what a test gives the core's points for running code (an engine, an
// environment, a tool, a renderer), as a device's feature with its manifest, and Kuraa's own, for host options.
import { contribute, defineHost, type HostFeature } from '@kuraa-writer/host-kit';
import { ENGINES, ENVIRONMENTS, RENDERERS, TOOLS, type Engine, type Environment, type Renderer, type Tool } from '@kuraa-writer/run-kit';
import { codeFeatures, codeManifests } from '@kuraa-writer/own-components/node';
import pandocFeature from '@kuraa-writer/render-pandoc';
import pandocPackage from '@kuraa-writer/render-pandoc/package.json' with { type: 'json' };
import { manifestOf } from './manifest-of.js';

/** A feature that runs code, and its manifest. */
export interface CodeFeature {
  feature: HostFeature;
  manifest: unknown;
}

/** A test's feature giving these to run code, each to its point, its manifest requiring those points. */
export function codeFeature(id: string, c: { engines?: Engine[]; environments?: Environment[]; tools?: Tool[]; renderers?: Renderer[] }): CodeFeature {
  const requires: { [point: string]: string } = {};
  if (c.engines?.length) requires[ENGINES.id] = '1.0';
  if (c.environments?.length) requires[ENVIRONMENTS.id] = '1.0';
  if (c.tools?.length) requires[TOOLS.id] = '1.0';
  if (c.renderers?.length) requires[RENDERERS.id] = '1.0';
  const contributes = [
    ...(c.engines ?? []).map((e) => contribute(ENGINES, e)),
    ...(c.environments ?? []).map((e) => contribute(ENVIRONMENTS, e)),
    ...(c.tools ?? []).map((t) => contribute(TOOLS, t)),
    ...(c.renderers ?? []).map((r) => contribute(RENDERERS, r)),
  ];
  return { feature: defineHost({ id, contributes }), manifest: manifestOf(id, { requires, scope: 'device', onByDefault: true }) };
}

/** Kuraa's own: R, Podman, Pandoc and TinyTeX (@kuraa-writer/own-components/node' `codeFeatures`). */
export const STANDARD_CODE: CodeFeature[] = codeFeatures.map((feature, i) => ({ feature, manifest: codeManifests[i] }));

/** Pandoc alone (render-pandoc): Markdown rendered with no environment, and files imported. */
export const PANDOC: CodeFeature = { feature: pandocFeature, manifest: pandocPackage.kuraa };

/** Host options' features and manifests: those given, then these features that run code. */
export function withCode(code: readonly CodeFeature[], o: { features?: readonly HostFeature[]; manifests?: readonly unknown[] } = {}): { features: HostFeature[]; manifests: unknown[] } {
  return { features: [...(o.features ?? []), ...code.map((c) => c.feature)], manifests: [...(o.manifests ?? []), ...code.map((c) => c.manifest)] };
}
