"use strict";

// Exercise the actual shared promise with simultaneous and late consumers.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../saas_theme/public/desk/branding.js"), "utf8");

async function check(call, expected) {
	let count = 0;
	const shell = {};
	const context = {
		saas_theme: { brand_shell: shell },
		document: {},
		$: () => ({ off() { return this; }, on() { return this; }, each() {} }),
		frappe: {
			provide() {},
			call({ method, type }) {
				count++;
				assert.equal(method, "saas_theme.branding.get_company_branding");
				assert.equal(type, "GET");
				return call();
			},
		},
	};
	vm.runInNewContext(source, context);
	const first = shell.get_company_branding();
	const concurrent = shell.apply_company_logo();
	assert.equal(first, shell.get_company_branding());
	const branding = await first;
	await concurrent;
	assert.equal(branding?.company, expected);
	await shell.apply_company_logo();
	assert.equal(count, 1);
}

(async () => {
	await check(async () => ({ message: { company: "Demo", company_logo: "/files/test.png" } }), "Demo");
	await check(async () => ({}));
	await check(async () => { throw Error("Offline"); });
	await check(() => { throw Error("Frappe is starting"); });
	console.log("Company branding lookup shared during and after startup, including fallback states.");
})().catch(error => { console.error(error); process.exitCode = 1; });
