#!/usr/bin/env node
"use strict";

// Exercise both real loaders over HTTP. Isolate unrelated Desk controllers.
// Compare the ordered rules, including @import conditions, in Chromium.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "../saas_theme/public");
const origin = "https://desk.test";
const prefix = "/assets/saas_theme/";
const ids = [
	"st-stability-refinement-v3-css", "st-child-table-precision-v5-css",
	"st-ui-precision-v6-css", "st-inline-search-css", "st-report-filters-css",
	"st-ui-precision-v6-2-css",
];
const hook = JSON.parse(execFileSync("python3", [path.join(__dirname, "theme_assets.py")]));
const builtLoader = hook.js.find(name => name.endsWith("/late_assets.js"));
assert.equal(builtLoader, "dist/theme/late_assets.js");

async function render(browser, loader) {
	const page = await browser.newPage({ viewport: { width: 540, height: 800 } });
	const requests = [], errors = [];
	page.on("pageerror", error => errors.push(error.message));
	try {
		await page.route(origin + "/**", route => {
			const url = new URL(route.request().url());
			if (url.pathname === "/desk") {
				return route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
			}
			if (!url.pathname.startsWith(prefix)) return route.abort();
			const file = url.pathname.slice(prefix.length);
			requests.push(file);
			if (file.endsWith(".js") && file !== loader && !file.endsWith("/search_results.js")) {
				return route.fulfill({ contentType: "text/javascript", body: "" });
			}
			const body = fs.readFileSync(path.join(root, file));
			if (file.startsWith("dist/") && file !== loader) {
				const hash = createHash("sha256").update(body).digest("hex").slice(0, 12);
				if (url.searchParams.get("v") !== hash) errors.push("Wrong content hash for " + file);
			}
			return route.fulfill({ body, contentType: file.endsWith(".css") ? "text/css" : "text/javascript" });
		});
		await page.goto(origin + "/desk");
		await page.evaluate(() => {
			window.frappe = {};
			window.saas_theme = { reportFilters: { repair_report_filter_row() {} } };
			window.$ = () => ({ off() { return this; }, on() { return this; } });
		});
		await page.addScriptTag({ url: prefix + loader });
		await page.waitForFunction(ids => ids.every(id => {
			const sheet = document.getElementById(id)?.sheet;
			return sheet?.cssRules.length && Array.from(sheet.cssRules).every(rule =>
				!(rule instanceof CSSImportRule) || rule.styleSheet?.cssRules.length);
		}), ids, { timeout: 8000 });
		await page.addScriptTag({ url: prefix + loader });
		assert.deepEqual(errors, []);
		assert.deepEqual(await page.locator('link[rel="stylesheet"]').evaluateAll(links =>
			links.map(link => link.id)), ids);
		const cssCount = requests.filter(file => file.endsWith(".css")).length;
		if (loader === builtLoader) assert.equal(cssCount, ids.length, "Built CSS must have no imports");
		else assert.ok(cssCount > ids.length, "Source CSS must load its features");
		const rules = await page.evaluate(ids => {
			function flatten(sheet, conditions = []) {
				return Array.from(sheet.cssRules).flatMap(rule => {
					if (rule instanceof CSSImportRule || rule instanceof CSSMediaRule) {
						const media = rule.media.mediaText;
						return flatten(rule.styleSheet || rule, media ? [...conditions, media] : conditions);
					}
					return [[...conditions, rule.cssText]];
				});
			}
			return ids.map(id => flatten(document.getElementById(id).sheet));
		}, [ids[0], ids.at(-1)]);
		console.log(loader, cssCount, "CSS requests across the late loader chain", rules.map(r => r.length));
		return rules;
	} finally {
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome" });
	try {
		const source = await render(browser, "core/late_assets.js");
		const built = await render(browser, builtLoader);
		for (const [i, sheet] of source.entries()) {
			assert.ok(sheet.length > 0);
			assert.equal(built[i].length, sheet.length);
			for (const [j, rule] of sheet.entries()) assert.deepEqual(built[i][j], rule, "Sheet " + i + " rule " + j);
		}
		console.log("Source and built late CSS rules, conditions, order and loader IDs match.");
	} finally {
		await browser.close();
	}
})().catch(error => { console.error(error); process.exitCode = 1; });
