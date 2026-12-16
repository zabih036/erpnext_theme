"use strict";

// Execute the public startup modules as ordinary Desk scripts, in hook order.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const { js } = JSON.parse(execFileSync("python3", [path.join(__dirname, "theme_assets.py")]));

function boot(setupComplete) {
	const calls = [], handlers = new Map();
	let ready, afterAjax;
	const context = vm.createContext({
		document: {},
		$: () => ({
			ready(fn) { ready = fn; },
			on(name, fn) { assert.ok(!handlers.has(name)); handlers.set(name, fn); },
		}),
		frappe: {
			boot: { setup_complete: setupComplete },
			after_ajax(fn) { afterAjax = fn; },
			provide(name) {
				let target = context;
				for (const part of name.split(".")) target = target[part] ||= {};
			},
		},
	});

	for (const file of js) {
		vm.runInContext(fs.readFileSync(path.join(__dirname, "../saas_theme/public", file), "utf8"), context);
		if (file === "core/base.js") break;
	}
	const { sidebar, attachments } = context.saas_theme;
	assert.equal(typeof sidebar.setup_user_menu, "function");
	assert.equal(typeof sidebar.show_user_menu, "function");
	assert.equal(attachments.get_file_info("notes.PDF").cls, "st-pdf");
	assert.equal(attachments.get_file_info("file.unknown").cls, "st-file");

	for (const name of ["restore_rail_state", "setup_user_menu", "listen_for_changes", "toggle_rail_visibility"]) {
		sidebar[name] = () => calls.push(name);
	}
	sidebar.build_workspace_rail = () => { sidebar.rail_built = true; calls.push("rail"); };
	attachments.listen = () => calls.push("attachments");
	ready();
	assert.deepEqual(calls, []);
	if (!setupComplete) {
		assert.equal(afterAjax, undefined);
		assert.equal(handlers.size, 0);
		return;
	}
	afterAjax();
	handlers.get("sidebar_setup")();
	assert.deepEqual(calls, ["restore_rail_state", "rail", "setup_user_menu", "listen_for_changes",
		"toggle_rail_visibility", "attachments", "setup_user_menu"]);
}
boot(false);
boot(true);
console.log("Desk boot, sidebar re-entry, menu registration and attachment types passed.");
