// Frozen (0434 §7): a device's feature contributing a tool to the core's `kuraa.run.tools` (run-kit, its point 1.0), as
// an author from elsewhere builds one; its build (built/) committed and never made again, and run against today's host
// by component-test's frozen.test.ts. Nothing is downloaded unless someone asks for it.
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { TOOLS, type Tool } from '@kuraa-writer/run-kit';

const INSIDE = '/opt/kuraa/tools/frozen';

export const frozenTool: Tool = {
  id: 'frozen.tool',
  label: 'A frozen tool',
  description: 'Contributed by a component built against kuraa.run.tools 1.0, and never built again.',
  version: '1.0.0',
  downloadBytes: 1000,
  architectures: ['x86_64', 'aarch64'],
  inside: INSIDE,
  path: () => [`${INSIDE}/bin`],
  installer: {
    image: { containerfile: 'FROM scratch\n' },
    files: { 'install.sh': 'mkdir -p "$KURAA_TARGET/bin"\n' },
    install: (view) => ({ argv: ['sh', `${view.files}/install.sh`], env: { KURAA_TARGET: INSIDE } }),
  },
};

export default defineHost({
  id: 'frozen.run',
  contributes: [contribute(TOOLS, frozenTool)],
});
