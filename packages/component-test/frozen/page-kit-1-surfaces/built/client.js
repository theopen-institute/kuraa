import { SHELL_SURFACES, contribute, definePage } from "@kuraa-writer/page-kit";
// packages/component-test/frozen/page-kit-1-surfaces/src/client.ts
var client_default = definePage("frozen.surfaces", () => ({ contributes: [contribute(SHELL_SURFACES, {
	id: "frozen.surfaces",
	label: "Frozen beside",
	place: { region: "beside" },
	about: "document",
	mount(element, frame) {
		const draw = () => {
			const view = frame.document?.view() ?? null;
			element.textContent = `Beside: ${view ? view.state.doc.textContent : "none"}`;
		};
		draw();
		const stop = frame.document?.onChange(draw);
		return () => {
			stop?.();
			element.textContent = "";
		};
	}
}), contribute(SHELL_SURFACES, {
	id: "frozen.surfaces.over",
	label: "Frozen over the editor",
	place: { layer: "over-editor" },
	mount(element, frame) {
		element.textContent = `Over: ${frame.editor ? frame.editor.state.doc.textContent : "none"}`;
	}
})] }));
export { client_default as default };
