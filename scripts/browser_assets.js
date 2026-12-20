"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

// Use the real hook order and model the controller moving its existing
// stylesheet to the end. Repeating that sheet can hide cascade regressions.
const { css: styles, late: bundles } = JSON.parse(execFileSync("python3",
	[path.join(__dirname, "theme_assets.py"), "--late-css"]));
const priority = ["overlays/priority.css", "forms/tabs.css"];
const late = ["core/stability.css", "grids/child_table.css", "inputs/checkbox_state.css", "navigation/inline_search.css", "reports/filters.css", "core/search_filters.css"];
module.exports = [...styles.filter(name => !priority.includes(name)), ...late, ...priority]
	.map(name => bundles[name] ?? fs.readFileSync(path.join(__dirname, "../saas_theme/public", name), "utf8"))
	.join("\n");
