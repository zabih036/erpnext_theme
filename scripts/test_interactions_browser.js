#!/usr/bin/env node
"use strict";

// Run the production modules in actual hook order against an isolated Desk DOM.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..", "saas_theme", "public");
const hooks = JSON.parse(execFileSync("python3", [path.join(__dirname, "theme_assets.py"), "desk"]));
const scripts = [
	...hooks.js.slice(hooks.js.indexOf("inputs/checks.js"), hooks.js.findIndex(name => name.endsWith("/late_assets.js"))),
	...hooks.js.slice(hooks.js.indexOf("grids/editor.js"), hooks.js.indexOf("core/interactions.js") + 1),
];
assert.equal(scripts.length, 9);
const tag = name => '<script src="/assets/saas_theme/' + name + '"></script>';
const markup = (dir, theme) => `<!doctype html><html dir="${dir}" data-theme="${theme}">
<head>${hooks.css.map(file => '<link rel="stylesheet" href="/assets/saas_theme/' + file + '?v=cache">').join("")}</head>
<body>
<div class="frappe-control" data-fieldtype="Check">
  <div class="checkbox"><div class="input-area"><input type="checkbox" checked></div><div class="disp-area"></div></div>
</div>
<div class="main-section" style="height:160px!important;overflow:auto!important">
  <div class="form-layout"><div class="form-page"><div class="form-tabs-list form-tabs-sticky-down"></div></div></div>
  <div style="height:1400px"></div>
</div>
<div class="modal show"><div class="frappe-control" data-fieldtype="Date"><input id="date"></div></div>
<div id="datepickers-container"><div class="datepicker active"></div></div>
<script>
  window.events = {};
  window.jQuery = () => ({
    data: () => ({ $datepicker: [document.querySelector(".datepicker")] }),
    on(name, cb) { if(events[name]) throw Error("Duplicate listener " + name); events[name] = cb; },
    off(name) { delete events[name]; return this; }
  });
</script>
${scripts.map(tag).join("")}
</body></html>`;

// Parsing a sheet separately can hide an unclosed rule that swallows the next
// file when grouped. Compare Chromium's actual rules in both delivery modes.
async function checkStyles(browser) {
	const page = await browser.newPage();
	try {
		const { css: sources } = JSON.parse(execFileSync("python3",
			[path.join(__dirname, "theme_assets.py"), "--sources"]));
		const read = name => fs.readFileSync(path.join(root, name), "utf8");
		const result = await page.evaluate(({ sources, delivered }) => {
			function parse(css) {
				const sheet = new CSSStyleSheet();
				sheet.replaceSync(css);
				return Array.from(sheet.cssRules, rule => rule.cssText);
			}
			const original = sources.flatMap(parse);
			const built = delivered.flatMap(parse);
			const mismatch = original.findIndex((rule, index) => rule !== built[index]);
			return { count: built.length, expected: original.length, mismatch };
		}, { sources: sources.map(read), delivered: hooks.css.map(read) });
		assert.ok(result.count > 0);
		assert.equal(result.count, result.expected);
		assert.equal(result.mismatch, -1, "CSS rule changed during grouping");
		console.log("Chromium CSS rules match across", sources.length, "sources and", hooks.css.length, "links");
	} finally {
		await page.close();
	}
}

// Mount a custom section after Desk startup. Exercise the real observer,
// including adding and removing fields without a route change.
async function checkLateSection(page, width) {
	await page.evaluate(() => {
		const column = '<div class="form-column"><form></form></div>';
		document.querySelector(".form-page").insertAdjacentHTML("beforeend",
			'<div class="form-section"><div id="dynamic" class="section-body">' +
			column.repeat(4) + '</div></div>');
		for (const [index, form] of document.querySelectorAll("#dynamic form").entries()) {
			if (index === 1) form.insertAdjacentHTML("beforebegin", '<label class="column-label">Terms</label>');
			if (index === 2) form.insertAdjacentHTML("beforebegin", '<p class="form-column-description">Notes</p>');
			for (let row = 0; row < 5; row++) {
				const title = index === 1 && row === 2 ? "A very long field label ".repeat(5) : "Label";
				form.insertAdjacentHTML("beforeend", '<div class="frappe-control"><div class="form-group">' +
					'<div class="clearfix"><label class="control-label">' + title + '</label></div>' +
					'<div class="control-input-wrapper"><input class="form-control" value="Kept"></div></div></div>');
			}
		}
	});
	const count = n => page.waitForFunction(n =>
		document.querySelector("#dynamic").style.getPropertyValue("--st-field-rows") === String(n), n);
	await count(5);
	if (width >= 768) {
		const spread = await page.evaluate(() => {
			const top = el => el.getBoundingClientRect().top;
			const forms = Array.from(document.querySelectorAll("#dynamic form"));
			return [0, 1, 2, 3, 4].map(row => {
				const tops = forms.map(form => top(form.querySelectorAll("input")[row]));
				return Math.max(...tops) - Math.min(...tops);
			});
		});
		assert.ok(spread.every(n => n < 1), JSON.stringify(spread));
	}
	await page.evaluate(() => {
		const form = document.querySelector("#dynamic form");
		form.append(form.firstElementChild.cloneNode(true));
	});
	await count(6);
	await page.evaluate(() => document.querySelector("#dynamic form").lastElementChild.remove());
	await count(5);
	assert.equal(await page.locator("#dynamic input").first().inputValue(), "Kept");
	await page.evaluate(() => document.querySelector("#dynamic").parentElement.remove());
}

async function check(browser, dir, theme, width) {
	const page = await browser.newPage({ viewport: { width, height: 800 } });
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	try {
		await page.route("https://desk.test/**", route => {
			const url = new URL(route.request().url());
			if (url.pathname === "/desk") return route.fulfill({ contentType: "text/html", body: markup(dir, theme) });
			const name = url.pathname.replace("/assets/saas_theme/", "");
			if (![...hooks.css, ...scripts].includes(name)) return route.abort();
			return route.fulfill({ path: path.join(root, name) });
		});
		await page.goto("https://desk.test/desk");
		await checkLateSection(page, width);
		for (let pass = 0; pass < 2; pass++) {
			if (pass) await page.reload();
			assert.deepEqual(errors, []);
			const checks = await page.evaluate(() => {
				const { checkFields, reportFilters } = window.saas_theme;
				const input = document.querySelector(".checkbox input");
				const edit = input.parentElement;
				const display = document.querySelector(".disp-area");
				checkFields.repair_checkboxes();
				const editable = display.classList.contains("hide") && !edit.classList.contains("hide");
				input.disabled = true;
				display.classList.remove("hide");
				checkFields.repair_checkboxes();
				return [editable, edit.classList.contains("hide"), !display.classList.contains("hide"),
					input.checked, typeof reportFilters.repair_report_filter_row];
			});
			assert.deepEqual(checks, [true, true, true, true, "function"]);
			await page.waitForSelector(".form-tabs-list.st-v7-tabs-at-top", { state: "attached" });
			await page.evaluate(() => { document.querySelector(".main-section").scrollTop = 100; });
			await page.waitForFunction(() => !document.querySelector(".st-v7-tabs-at-top"));
			await page.evaluate(() => { document.querySelector(".main-section").scrollTop = 0; });
			await page.waitForFunction(() => !!document.querySelector(".st-v7-tabs-at-top"));
			await page.addStyleTag({ content: "body { --late-test: 1; }" });
			await page.waitForFunction(() => document.head.lastElementChild.id === "st-form-tabs-css" &&
				document.head.lastElementChild.previousElementSibling.id === "st-ui-consolidation-v7-css");
			for (const name of ["overlays/priority.css", "forms/tabs.css"]) {
				const link = page.locator(`link[href*="/${name}"]`);
				assert.equal(await link.count(), 1);
				assert.match(await link.getAttribute("href"), /[?]v=cache$/);
			}
			await page.evaluate(() => document.querySelector("#date").dispatchEvent(new FocusEvent("focusin", { bubbles: true })));
			await page.waitForFunction(() => !!document.querySelector(".st-modal-datepicker-layer"));
			await page.evaluate(() => window.events["page-change.saasUiV7"]());
			assert.equal(await page.locator(".st-modal-datepicker-layer").count(), 0);
			await page.addScriptTag({ content: fs.readFileSync(path.join(root, "core/interactions.js"), "utf8") });
			assert.deepEqual(errors, []);
		}
		console.log("Desk lifecycle passed", dir, theme, width);
	} finally {
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome" });
	try {
		await checkStyles(browser);
		await check(browser, "ltr", "light", 1366);
		await check(browser, "rtl", "dark", 390);
	} finally {
		await browser.close();
	}
})().catch(error => { console.error(error); process.exitCode = 1; });
