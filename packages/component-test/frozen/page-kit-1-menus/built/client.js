import { SHELL_MENUS, contribute, definePage } from "@kuraa-writer/page-kit";
// packages/component-test/frozen/page-kit-1-menus/src/client.ts
var client_default = definePage("frozen.menus", () => ({ contributes: [contribute(SHELL_MENUS, {
	group: "Frozen menus",
	documentMenu: (doc) => {
		const view = doc.view();
		const words = view ? view.state.doc.textContent.split(/\s+/).filter(Boolean).length : null;
		return [{
			note: words === null ? `No view of ${doc.path}` : `${words} words in ${doc.path}`,
			testid: "frozen-menus"
		}];
	}
})] }));
export { client_default as default };
