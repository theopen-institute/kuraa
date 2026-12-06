import { contribute, defineHost } from "@kuraa-writer/host-kit";
import { TOOLS } from "@kuraa-writer/run-kit";
// packages/component-test/frozen/run-kit-1/src/host.ts
var INSIDE = "/opt/kuraa/tools/frozen";
var frozenTool = {
	id: "frozen.tool",
	label: "A frozen tool",
	description: "Contributed by a component built against kuraa.run.tools 1.0, and never built again.",
	version: "1.0.0",
	downloadBytes: 1e3,
	architectures: ["x86_64", "aarch64"],
	inside: INSIDE,
	path: () => [`${INSIDE}/bin`],
	installer: {
		image: { containerfile: "FROM scratch\n" },
		files: { "install.sh": "mkdir -p \"$KURAA_TARGET/bin\"\n" },
		install: (view) => ({
			argv: ["sh", `${view.files}/install.sh`],
			env: { KURAA_TARGET: INSIDE }
		})
	}
};
var host_default = defineHost({
	id: "frozen.run",
	contributes: [contribute(TOOLS, frozenTool)]
});
export { host_default as default, frozenTool };
