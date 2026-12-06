import { SHELL_MENUS, contribute, definePage } from "@kuraa-writer/page-kit";
// packages/component-test/frozen/page-kit-1/src/client.ts
var client_default = definePage("frozen.page", (ctx) => ({ contributes: [contribute(SHELL_MENUS, {
	group: "Frozen",
	commands: [{
		id: "frozen-say",
		label: "Say it",
		run: () => ctx.notify("From a frozen page half.")
	}],
	documentMenu: (doc) => [{
		note: `Frozen, at ${doc.path}`,
		testid: "frozen-page"
	}]
})] }));
export { client_default as default };
