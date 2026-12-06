import { defineFormat } from "@kuraa-writer/format-kit";
import { createTextType } from "@kuraa-writer/text-type";
// packages/component-test/frozen/prosemirror-kit-1/src/type.ts
var edited = createTextType({
	id: "frozen.edited",
	label: "Frozen edited notes",
	description: "Notes in .frozenpm files, with an editor module built against kuraa.prosemirror 1.0",
	files: [{ extensions: [".frozenpm"] }],
	newFileExtensions: [".frozenpm"]
});
// packages/component-test/frozen/prosemirror-kit-1/src/host.ts
var host_default = defineFormat({ type: edited });
export { host_default as default };
