import { defineRoute } from "@kuraa-writer/feature-kit";
import { defineHost, route } from "@kuraa-writer/host-kit";
// packages/component-test/frozen/host-kit-1/src/host.ts
/** A Standard Schema written out, as any library speaking it gives one (zod, in the template): nothing built in. */
function schema(what, check) {
	return { "~standard": {
		version: 1,
		vendor: "frozen",
		validate: (v) => {
			const value = check(v);
			return value === void 0 ? { issues: [{ message: `not ${what}` }] } : { value };
		}
	} };
}
var HELLO = defineRoute({
	method: "GET",
	path: "hello",
	query: schema("a name", (v) => ({ name: typeof v?.name === "string" ? v.name : "you" })),
	reply: schema("a greeting", (v) => v)
});
var host_default = defineHost({
	id: "frozen.host",
	workspace: (ctx) => ({ routes: [route(HELLO, ({ query }) => ({
		hello: `Hello, ${query.name}`,
		id: ctx.id,
		settings: ctx.settings()
	}))] })
});
export { host_default as default };
