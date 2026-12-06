import { definePage } from "@kuraa-writer/page-kit";
// packages/component-test/frozen/platform-kit-1/src/client.ts
var client_default = definePage("frozen.platform", (ctx) => {
	ctx.onMoment((moment) => {
		const haptics = ctx.platform("haptics");
		if (!haptics) return;
		if (moment === "refused") haptics.notice("error");
		else haptics.impact("light");
	});
});
export { client_default as default };
