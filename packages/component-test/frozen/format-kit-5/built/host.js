import { defineFormat } from "@kuraa-writer/format-kit";
import { createTextType } from "@kuraa-writer/text-type";
// packages/component-test/frozen/format-kit-5/src/host.ts
var notes = createTextType({
	id: "frozen.notes",
	label: "Frozen notes",
	description: "Notes in .frozen files, a format built against kuraa.format 4.0",
	files: [{ extensions: [".frozen"] }],
	newFileExtensions: [".frozen"]
});
var host_default = defineFormat({ type: notes });
export { host_default as default, notes };
