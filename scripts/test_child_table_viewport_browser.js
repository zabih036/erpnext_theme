#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const publicDir = path.join(__dirname, "..", "saas_theme", "public");
const addScript = (page, asset) => page.addScriptTag({ path: path.join(publicDir, asset) });

async function dialogs(browser) {
	const page = await browser.newPage();
	try {
		await page.setContent(`<div id="owner" class="modal show" style="z-index:1050">
		  <div class="form-grid"><div id="row" class="grid-row grid-row-open">
		    <div id="editor" class="form-in-grid"><input id="item" value="Sample Item"></div>
		  </div></div>
		</div><div id="selector" class="modal" style="z-index:1060"><button>Search</button></div>`);
		await addScript(page, "grids/editor.js");
		const result = await page.evaluate(() => {
			const { gridEditor } = saas_theme;
			const owner = document.getElementById("owner");
			const selector = document.getElementById("selector");
			const editor = document.getElementById("editor");
			const item = document.getElementById("item");
			function state() {
				return [editor.matches(":popover-open"), getComputedStyle(editor).visibility,
					editor.parentElement.id, item.value];
			}
			// Put the higher-z dialog first: DOM order alone would favor the owner.
			document.body.prepend(selector);
			gridEditor.scanEditors();
			item.focus();
			const initial = { layout: state(), focus: document.activeElement === item };
			selector.classList.add("show");
			gridEditor.syncModalLayers();
			const covered = state();
			selector.classList.remove("show");
			gridEditor.syncModalLayers();
			const resumed = state();
			owner.classList.remove("show");
			gridEditor.syncModalLayers();
			const closed = state();
			return { initial, covered, resumed, closed };
		});
		const visible = [true, "visible", "row", "Sample Item"];
		const hidden = [false, "hidden", "row", "Sample Item"];
		assert.deepEqual(result, {initial: {layout: visible, focus: true}, covered: hidden,
			resumed: visible, closed: hidden});
	} finally {
		await page.close();
	}
}

async function inline(browser, dir, fallback) {
	const page = await browser.newPage({ viewport: { width: 390, height: 660 } });
	try {
		await page.setContent(`<html dir="${dir}"><style>
		  body {margin:0} #field {position:fixed;left:48px;top:523px;width:70px;height:30px}
		  #item {width:100%; box-sizing:border-box} ul {padding:0}
		  ul.st-v7-inline-grid-popup {overflow:auto;box-sizing:border-box}
		  li {height:32px}
		  </style><body><div class="form-grid"><div class="grid-row editable-row">
		  <div class="grid-field" id="field"><div class="awesomplete">
		    <input id="item" data-fieldtype="Link" aria-controls="options">
		    <ul id="options" role="listbox">${"<li role='option'>Sample Item</li>".repeat(12)}</ul>
		  </div></div></div></div></body></html>`);
		// This models the unobscured keyboard viewport without moving the layout viewport.
		await page.evaluate(() => {
			Object.defineProperties(window.visualViewport, {
				height: { value: 440, configurable: true }, width: { value: 320, configurable: true },
				offsetTop: { value: 130, configurable: true }, offsetLeft: { value: 25, configurable: true },
			});
		});
		// The late compatibility script can arrive either side of the owner.
		if (fallback === "before") await addScript(page, "grids/inline_link.js");
		await addScript(page, "grids/editor.js");
		if (fallback === "after") await addScript(page, "grids/inline_link.js");
		await page.locator("#item").focus();
		await page.evaluate(() => saas_theme.gridEditor.scanGridPopups());
		const bounds = () => page.evaluate(() => {
			const rect = e => e.getBoundingClientRect().toJSON();
			return { anchor: rect(document.getElementById("item")), list: rect(document.getElementById("options")),
				focus: document.activeElement.id, marker: document.querySelector("body > #options") !== null };
		});
		// Exercise callbacks from the historical shim after the owner positions the list.
		await page.locator("#item").dispatchEvent("input");
		await page.waitForTimeout(180);
		const placed = await bounds();
		assert.ok(placed.list.bottom <= placed.anchor.top - 4, JSON.stringify(placed));
		assert.ok(placed.list.top >= 140 && placed.list.left >= 35 && placed.list.right <= 335);
		assert.ok(placed.list.width >= 179 && placed.list.height >= 64);
		assert.equal(placed.focus, "item");
		assert.equal(placed.marker, true);

		await page.evaluate(() => {
			document.getElementById("field").style.top = "190px";
			saas_theme.gridEditor.repositionGridPopups();
		});
		const scrolled = await bounds();
		assert.ok(scrolled.list.top >= scrolled.anchor.bottom + 4);
		assert.ok(scrolled.list.bottom <= 561);
		await page.evaluate(() => {
			document.getElementById("options").hidden = true;
			saas_theme.gridEditor.scanGridPopups();
		});
		assert.equal(await page.locator(".awesomplete > #options").count(), 1);
		assert.equal(await page.locator("#options").evaluate(node => node.style.position), "");
	} finally {
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome" });
	try {
		await dialogs(browser);
		for (const dir of ["ltr", "rtl"]) {
			await inline(browser, dir, "none");
			await inline(browser, dir, dir === "ltr" ? "before" : "after");
		}
		console.log("Child editor modal ownership, nested selector, and keyboard viewport passed in LTR and RTL.");
	} finally {
		await browser.close();
	}
})().catch(error => { console.error(error); process.exitCode = 1; });
