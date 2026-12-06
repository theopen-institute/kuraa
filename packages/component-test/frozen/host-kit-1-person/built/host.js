import { defineRoute } from "@kuraa-writer/feature-kit";
import { defineHost, route } from "@kuraa-writer/host-kit";
// packages/component-test/frozen/host-kit-1-person/src/host.ts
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
var GIVEN = (path) => defineRoute({
	method: "GET",
	path,
	reply: schema("what it was given", (v) => v)
});
var WORKSPACE = GIVEN("workspace-given");
var PERSON = GIVEN("person-given");
/** What a part is given of its credential and its download. */
async function given(part, ctx) {
	const credential = await ctx.credential("key");
	const download = await ctx.download("frozen-model").state();
	return {
		part,
		credential: credential ? credential.account.name : null,
		download: download.state
	};
}
var host_default = defineHost({
	id: "frozen.person",
	credentials: [{
		name: "key",
		label: "Frozen key",
		async check({ secret }) {
			if (!secret.startsWith("f-")) throw new Error("Not a frozen key.");
			return {
				credential: secret,
				account: { name: "frozen" }
			};
		}
	}],
	downloads: [{
		id: "frozen-model",
		label: "Frozen model",
		description: "Nothing, never fetched.",
		version: "1",
		downloadBytes: 1,
		present: async () => null,
		fetch: async () => {
			throw new Error("Frozen: never fetched.");
		},
		remove: async () => void 0
	}],
	person: (ctx) => {
		let changed = 0;
		ctx.onCredentialsChange(() => void changed++);
		return { routes: [route(PERSON, () => given("person", ctx))] };
	},
	workspace: (ctx) => ({ routes: [route(WORKSPACE, () => given("workspace", ctx))] })
});
export { host_default as default };
