"use strict";

const assert = require("node:assert/strict");
const { join } = require("node:path");
const { chromium } = require("playwright");
const css = require("./browser_assets");

async function check(browser, dir, width) {
	const page = await browser.newPage({ viewport: { width, height: 800 } });
	const errors = [];
	page.on("pageerror", err => errors.push(err.message));
	page.setDefaultTimeout(4000);
	try {
		await page.setContent(`<!doctype html><html dir="${dir}"><body>
			<div class="form-grid"><div class="grid-body"><div class="grid-row">
			<div class="data-row editable-row"></div></div></div></div></body></html>`);
		await page.addStyleTag({ content: css + ".hide-control,.hide {display:none!important}" });
		await page.addScriptTag({ path: require.resolve("jquery") });
		await page.evaluate(() => {
			const names = ["debit_in_account_currency", "credit_in_account_currency"];
			const df = fieldname => ({ fieldname, fieldtype: "Currency", permlevel: 0, in_list_view: 1 });
			const grid = { display_status: "Write", allow_on_grid_editing: () => true, is_editable: () => true,
				docfields: names.map(df), visible_columns: names.map(name => [df(name), 150]), grid_rows: [] };
			window.handlers = {};
			window.frappe = {
				ui: { form: { on(dt, event, fn) { handlers[event] = fn; } } },
				get_route: () => ["Form", "Journal Entry", cur_frm.doc.name],
				get_meta: () => ({}),
				meta: { docfield_map: { "Journal Entry Account": Object.fromEntries(names.map(n => [n, df(n)])) } },
				perm: { get_field_display_status: f => f.hidden ? "None" : "Write" },
			};
			window.cur_frm = { doctype: "Journal Entry", doc: { name: "JV-1", docstatus: 0 },
				get_perm: () => true, fields_dict: { accounts: { grid } } };
			window.newEntry = number => {
				const name = "new-journal-entry-" + number;
				handlers.after_save(cur_frm);
				cur_frm.doc = { name, docstatus: 0, __islocal: 1 };
				cur_frm.docname = name;
				$(document).trigger("form-refresh", [cur_frm]);
				const row = { doc: { parent: name, name: "row-" + number, docstatus: 0 }, grid,
					row: $(".data-row").empty(), columns: {}, docfields: names.map(df) };
				grid.last_docname = name;
				grid.grid_rows = [row];
				for (const [index, fieldname] of names.entries()) {
					const column = $('<div class="grid-static-col" data-fieldtype="Currency">').appendTo(row.row);
					column.df = df(fieldname);
					column.static_area = $('<div class="static-area">').hide().appendTo(column);
					column.field_area = $('<div class="field-area">').appendTo(column);
					const $wrapper = $('<div class="frappe-control">').appendTo(column.field_area);
					const $input = $('<input class="form-control">').attr("name", fieldname).appendTo($wrapper);
					column.field = {
						df: column.df, disp_status: "Write", $wrapper, $input,
						get_status() { return this.df.hidden ? "None" : "Write"; },
						refresh() {
							this.disp_status = this.get_status();
							$wrapper.toggleClass("hide-control", this.disp_status === "None");
							$input.val(row.doc[fieldname] || "");
						},
					};
					row.columns[fieldname] = column;
				}
				$(document).trigger("grid-row-render", [row]);
				handlers.refresh(cur_frm);
				handlers.onload_post_render(cur_frm);
				// Emulate a late Frappe repaint with no additional row event.
				setTimeout(() => {
					row.columns[names[0]].field_area.hide();
					row.columns[names[1]].field.$wrapper.addClass("hide-control");
					window.repainted = number;
				}, 55);
			};
		});
		for (const name of ["grids/editor", "forms/tabs", "forms/fields", "inputs/datepicker",
			"forms/journal_entry", "reports/columns", "core/interactions"]) {
			await page.addScriptTag({ path: join(__dirname, "../saas_theme/public", name + ".js") });
		}
		for (const n of [2, 3]) {
			await page.evaluate(n => newEntry(n), n);
			await page.waitForFunction(n => window.repainted === n, n);
			const inputs = page.locator(".grid-static-col input:visible");
			await inputs.nth(1).waitFor();
			await inputs.first().fill("525");
			await inputs.nth(1).fill("275");
			await page.waitForTimeout(550);
			assert.deepEqual(await inputs.evaluateAll(fields => fields.map(f => f.value)), ["525", "275"]);
			await page.evaluate(n => {
				cur_frm.doc.__islocal = 0;
				cur_frm.doc.name = "JV-" + n;
			}, n);
		}
		assert.deepEqual(errors, []);
		console.log("Save and New twice without reloading, editable Debit and Credit passed", dir, width);
	} finally { await page.close(); }
}

(async () => {
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
	try {
		await check(browser, "ltr", 1280);
		await check(browser, "rtl", 390);
	} finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
