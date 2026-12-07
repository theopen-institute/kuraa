import { SHELL_TABS, contribute, definePage } from "@kuraa-writer/page-kit";
// packages/component-test/frozen/page-kit-1-tabs/src/client.ts
var client_default = definePage("frozen.tabs", () => ({ contributes: [contribute(SHELL_TABS, {
	shows: "folder",
	id: "list",
	label: "Frozen list",
	mount(element, tab) {
		element.textContent = `Folder ${tab.folder() || "(top)"}`;
		return () => {
			element.textContent = "";
		};
	}
}), contribute(SHELL_TABS, {
	shows: "document",
	id: "plain",
	label: "Frozen surface",
	opens: (type) => type.id === "frozen-plain",
	mount(element, frame) {
		element.textContent = `Document ${frame.path}`;
		const doc = {
			path: frame.path,
			type: frame.type,
			selection: () => null,
			view: () => null,
			source: () => false,
			header: () => null,
			state: () => null,
			onChange: () => () => void 0,
			reveal: () => void 0,
			command: () => false,
			run: () => false,
			text: () => element.textContent,
			replaceText: () => false,
			focus: () => void 0,
			place: () => null
		};
		frame.opened(doc);
		frame.said({ title: "Frozen" });
		return () => frame.opened(null);
	}
})] }));
export { client_default as default };
