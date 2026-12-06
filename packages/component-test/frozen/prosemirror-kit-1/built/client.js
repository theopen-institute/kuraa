import { Plugin, PluginKey } from "prosemirror-state";
import { defineFormat } from "@kuraa-writer/prosemirror-kit";
import { createTextType } from "@kuraa-writer/text-type";
// packages/component-test/frozen/prosemirror-kit-1/src/type.ts
var edited = createTextType({
	id: "frozen.edited",
	label: "Frozen edited notes",
	description: "Notes in .frozenpm files, with an editor module built against kuraa.prosemirror 1.0",
	files: [{ extensions: [".frozenpm"] }],
	newFileExtensions: [".frozenpm"]
});
// packages/component-test/frozen/prosemirror-kit-1/src/client.ts
var COUNT = new PluginKey("frozen-count");
var client_default = defineFormat({
	type: edited,
	editor: {
		label: "Frozen editing",
		plugins: (ctx) => [new Plugin({
			key: COUNT,
			state: {
				init: () => 0,
				apply: (tr, n) => tr.docChanged && !ctx.isRemote(tr) ? n + 1 : n
			}
		})]
	}
});
export { COUNT, client_default as default };
