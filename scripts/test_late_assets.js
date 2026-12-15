#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const nodes = new Map();
const document = {
	getElementById: id => nodes.get(id),
	createElement: tag => ({ tag }),
	head: {
		appendChild(node) {
			assert.ok(!nodes.has(node.id), "Duplicate " + node.id);
			nodes.set(node.id, node);
		},
	},
};
const ctx = vm.createContext({ document, window: {} });
const run = name => vm.runInContext(fs.readFileSync(path.join(__dirname, "../saas_theme/public", name), "utf8"), ctx);

for (let i = 0; i < 2; i++) {
	run("core/late_assets.js");
	run("grids/inline_link_loader.js");
}
const expected = [
	["st-stability-refinement-v3-css", "core/stability.css"],
	["st-stability-refinement-v3-js", "core/stability.js"],
	["st-ui-precision-v4-js", "navigation/profile.js"],
	["st-child-table-precision-v5-css", "grids/child_table.css"],
	["st-child-table-precision-v5-js", "grids/child_table.js"],
	["st-ui-precision-v6-css", "inputs/checkbox_state.css"],
	["st-inline-search-css", "navigation/inline_search.css"],
	["st-report-filters-css", "reports/filters.css"],
	["st-ui-precision-v6-js", "navigation/inline_search.js"],
	["st-ui-precision-v6-2-js", "navigation/search_results.js"],
	["saas-theme-inline-grid-popup-v5-css", "grids/inline_link.css"],
	["saas-theme-inline-grid-popup-v5-js", "grids/inline_link.js"],
];
assert.deepEqual([...nodes.keys()], expected.map(([id]) => id));
for (const [id, file] of expected) {
	const node = nodes.get(id);
	const css = file.endsWith(".css");
	const url = css ? node.href : node.src;
	assert.equal(url.split("?")[0], "/assets/saas_theme/" + file);
	assert.equal(node.tag, css ? "link" : "script");
	if (css) assert.equal(node.rel, "stylesheet");
	else if (file === "grids/inline_link.js") assert.equal(node.async, false);
	else assert.equal(node.defer, true);
}
console.log("Late asset IDs, URL order, script timing and duplicate guards passed.");
