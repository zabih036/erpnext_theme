#!/usr/bin/env node
"use strict";

// v16 Form, Section, Column and Control wrappers with the complete Desk styles.
// Currency changes replace the heading's children while the heading stays bound.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const css = require("./browser_assets");
const fields = require.resolve("../saas_theme/public/forms/fields.js");

const field = (name, label, hidden = false) => `
	<div class="frappe-control${hidden ? " hide-control" : ""}" data-fieldname="${name}" data-fieldtype="Currency">
		<div class="form-group">
			<div class="clearfix"><label class="control-label">${label}</label><span class="help"></span></div>
			<div class="control-input-wrapper"><div class="control-input hide"></div>
				<div class="control-value like-disabled-input">1,850,000.00 ؋</div>
			</div>
		</div>
	</div>`;
const columns = (...entries) => entries.map(entry =>
	`<div class="form-column col-sm-${12 / entries.length}"><form>${entry}</form></div>`).join("");
const heading = title => `<div class="section-head collapsible collapsed" tabindex="0">${title}
	<span class="collapse-indicator"><svg width="15" height="15"><path d="M5 3l5 5-5 5"/></svg></span></div>`;

function markup(dir, theme) {
	return `<!doctype html><html dir="${dir}" data-theme="${theme}"><head><style>
		*{box-sizing:border-box} body{margin:0;font:14px Arial}
		.hide,.hide-control{display:none!important}
		.section-body{display:flex;flex-wrap:wrap}.form-section{padding:0 10px}
		.std-form-layout .section-head,.std-form-layout .section-body{margin:auto!important}
		.form-column{width:100%}.section-head.collapsible{cursor:pointer}
		@media(min-width:576px){
			.col-sm-4{flex:0 0 33.333%;max-width:33.333%}
			.col-sm-6{flex:0 0 50%;max-width:50%}
		}
	</style></head><body>
	<div data-page-route="Purchase Invoice"><div class="std-form-layout"><div class="form-layout">
	<div class="form-page"><div class="form-tabs-list"></div><div class="form-tab-content"><div class="tab-pane active">
		<div class="form-section"><div class="section-body" id="items">${columns(
			field("total_qty", "Total Quantity") + field("total_net_weight", "Total Net Weight", true),
			field("base_total", "Base", true) + field("base_net_total", "Net", true) +
				field("claimed_landed_cost_amount", "Claimed Landed Cost Amount (Company Currency) (AFN)"),
			field("total", "Total (AFN)") + field("net_total", "Net", true)
		)}</div></div>
		<div class="form-section" data-fieldname="totals_section" id="totals">${heading("Totals")}
			<div class="section-body hide">${columns(
				field("grand_total", "Grand Total (AFN)") + field("in_words", "In Words"),
				field("rounding_adjustment", "Rounding Adjustment (Company Currency) (AFN)") +
					field("rounded_total", "Rounded Total (AFN)")
			)}</div></div>
		<div class="form-section"><div class="section-body" id="advance">${columns(
			field("total_advance", "Total Advance (AFN)"), field("outstanding_amount", "Outstanding Amount (AFN)")
		)}</div></div>
		<div class="form-section" id="discount">${heading("Additional Discount")}<div class="section-body hide"></div></div>
		<div class="form-section" id="plain"><div class="section-head">Details</div></div>
	</div></div></div></div></div></div>
	<script>
		const head = document.querySelector("#totals .section-head");
		const indicator = head.querySelector(".collapse-indicator");
		function toggle() {
			const hide = head.classList.toggle("collapsed");
			head.nextElementSibling.classList.toggle("hide", hide);
			indicator.innerHTML = "<svg></svg>";
		}
		head.addEventListener("click", toggle);
		head.addEventListener("keydown", event => { if (event.key === "Enter") toggle(); });
		head.textContent = "Totals (AFN)";
	</script></body></html>`;
}

async function check(browser, width, dir, theme, layout) {
	const page = await browser.newPage({ viewport: { width, height: 950 } });
	try {
		await page.setContent(markup(dir, theme));
		await page.addStyleTag({ content: css });
		await page.addScriptTag({ path: fields });
		await page.evaluate(layout => {
			const formPage = document.querySelector(".form-page");
			if (layout !== "Purchase Invoice") {
				document.querySelector("[data-page-route]").dataset.pageRoute = layout;
				document.querySelectorAll("[data-fieldname]").forEach((el, i) => {
					el.dataset.fieldname = "custom_field_" + i;
				});
				document.querySelectorAll(".frappe-control").forEach(el => el.dataset.fieldtype = "Data");
			}
			if (layout === "Custom DocType" || layout === "Quick Entry") {
				formPage.replaceChildren(...formPage.querySelectorAll(".tab-pane > .form-section"));
				formPage.parentElement.classList.add("st-section-card-form");
			}
			if (layout === "Quick Entry") {
				document.querySelector(".std-form-layout").className = "modal-body";
			}
			const fields = window.saas_theme.formFields;
			fields.collectSections(document);
			fields.alignSections();
		}, layout);
		const head = page.locator("#totals .section-head");
		const body = page.locator("#totals .section-body");
		const arrow = () => head.evaluate(el => {
			const style = getComputedStyle(el, "::after");
			if (style.content === "none" || parseFloat(style.borderRightWidth) < 1) return null;
			const matrix = new DOMMatrix(style.transform);
			return Math.round(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI);
		});
		const collapsed = dir === "rtl" ? 135 : -45;
		assert.equal(await arrow(), collapsed);
		assert.ok(!(await body.isVisible()));
		for (const id of ["discount", "plain"]) {
			assert.equal(await page.locator("#" + id + " .section-head").evaluate(el =>
				getComputedStyle(el, "::after").content), "none");
		}
		await head.click();
		assert.ok(await body.isVisible());
		assert.equal(await arrow(), 45);
		await head.evaluate(el => { el.textContent = "Totals (USD)"; });
		assert.equal(await arrow(), 45);

		const issues = await page.evaluate(() => {
			const issues = [];
			const rect = el => el.getBoundingClientRect();
			const bounds = rect(document.querySelector("#totals .section-head"));
			const near = (a, b) => Math.abs(a - b) < 1;
			for (const selector of ["#items", "#totals .section-body", "#advance"]) {
				const row = document.querySelector(selector);
				const cells = [...row.querySelectorAll(".control-value")].filter(el => el.offsetWidth);
				const boxes = cells.map(rect);
				if (!near(Math.min(...boxes.map(b => b.left)), bounds.left) ||
					!near(Math.max(...boxes.map(b => b.right)), bounds.right)) {
					issues.push([selector, "outer edges", bounds.left, bounds.right, boxes.map(b => [b.left, b.right])]);
				}
				if (innerWidth < 768) {
					if (boxes.some((b, i) => i && b.top < boxes[i - 1].bottom)) issues.push([selector, "stack"]);
				} else {
					const tops = boxes.map(b => b.top);
					if (selector === "#totals .section-body"
						? !near(tops[0], tops[2]) || !near(tops[1], tops[3])
						: !tops.every(t => near(t, tops[0]))) issues.push([selector, "baseline", tops]);
				}
				for (const el of cells) {
					if (el.scrollWidth > el.clientWidth + 1) issues.push([selector, "clipped amount"]);
				}
			}
			if (document.documentElement.scrollWidth > innerWidth) issues.push("page overflow");
			return issues;
		});
		assert.deepEqual(issues, [], JSON.stringify({layout, width, dir, issues}));
		assert.equal(await page.locator(".hide-control:visible").count(), 0);
		await head.press("Enter");
		assert.ok(!(await body.isVisible()));
		assert.equal(await arrow(), collapsed);
		await head.evaluate(el => el.append(document.querySelector("#discount .collapse-indicator").cloneNode(true)));
		assert.equal(await arrow(), null, "Restored native icon must replace the fallback");
		assert.equal(await page.locator("#items").evaluate(el => getComputedStyle(el).display),
			width < 768 ? "flex" : "grid");
		console.log("Form chevrons and field alignment passed", layout, width, dir, theme);
	} finally {
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome" });
	try {
		for (const width of [1320, 800, 600, 360]) {
			for (const layout of ["Purchase Invoice", "Sales Invoice", "Custom DocType", "Quick Entry"]) {
				await check(browser, width, "ltr", "light", layout);
				await check(browser, width, "rtl", "dark", layout);
			}
		}
	} finally {
		await browser.close();
	}
})().catch(error => { console.error(error); process.exitCode = 1; });
