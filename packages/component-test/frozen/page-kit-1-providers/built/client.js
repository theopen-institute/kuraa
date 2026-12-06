import { SHELL_PROVIDERS, contribute, definePage } from "@kuraa-writer/page-kit";
// packages/component-test/frozen/page-kit-1-providers/src/client.ts
var client_default = definePage("frozen.providers", (ctx) => ({ contributes: [contribute(SHELL_PROVIDERS, {
	folderText: (_folder, names) => names.includes("frozen.md") ? "frozen.md" : null,
	openLink: (href) => {
		if (!href.startsWith("frozen:")) return false;
		ctx.notify(`Opened ${href}`);
		return true;
	}
})] }));
export { client_default as default };
