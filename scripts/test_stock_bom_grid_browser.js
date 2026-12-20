#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const css = require("./browser_assets");
const runtime = path.resolve(__dirname, "../saas_theme/public/grids/selection.js");

const stock = [
	["s_warehouse", "Source Warehouse", 60],
	["t_warehouse", "Target Warehouse", 117],
	["item_code", "Item Code", 218],
	["qty", "Qty", 98],
	["amount", "Amount", 100],
	["valuation_rate", "Valuation Rate", 100],
	["uom", "UOM", 140],
	["additional_cost", "Additional Cost", 100],
	["basic_rate", "Basic Rate (as per Stock UOM)", 100],
];
const bom = [
	["item_code", "Item Code", 140],
	["item_name", "Item Name", 140],
	["description", "Description", 300],
	["stock_qty", "Stock Qty", 100],
	["rate", "Rate", 100],
	["qty_consumed_per_unit", "Qty Consumed Per Unit", 100],
	["amount", "Amount", 100],
];
const esc = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const col = ([name, label, width], heading) => '<div class="grid-static-col col" data-fieldname="' + name +
	'" style="width:' + width + 'px;flex:0 0 ' + width + 'px"><div class="static-area">' +
	(heading ? esc(label) + '<div class="grid-col-resize-handle"></div>' : "Sample") + "</div></div>";
const cells = (cols, heading) => '<div class="row-check col"></div><div class="row-index col"></div>' +
	cols.map(c => col(c, heading)).join("") + '<div class="col">' +
	(heading ? "" : '<div class="btn-open-row"><a><svg aria-hidden="true" width="12" height="12"></svg></a></div>') + "</div>";

function grid(field, cols, id) {
	return '<div class="frappe-control" data-fieldname="' + field + '" data-fieldtype="Table">' +
	'<div id="' + id + '" class="grid-field"><div class="form-grid-container"><div class="form-grid">' +
	'<div class="grid-heading-row"><div class="grid-row"><div class="data-row">' + cells(cols, true) +
	'</div></div></div><div class="grid-body"><div class="rows"><div class="grid-row" data-name="sample">' +
	'<div class="data-row">' + cells(cols, false) + '</div>' +
	'<div class="form-in-grid" hidden><button type="button" class="grid-collapse-row">Collapse</button>' +
	'<input value="Do not change"></div></div></div></div></div></div></div></div>';
}

async function fixture(browser, width, dir, type) {
	const page = await browser.newPage({viewport: {width: Math.max(width + 20, 390), height: 840}});
	page.setDefaultTimeout(5000);
	const field = type === "BOM" ? "exploded_items" : "items";
	const cols = type === "BOM" ? bom : stock;
	await page.setContent('<!doctype html><html dir="' + dir + '"><head><style>' + css +
	'body{margin:0}.fixture{width:min(calc(100vw - 16px),' + width + 'px);margin:8px}' +
	'.fixture .data-row{display:flex;flex-wrap:nowrap;margin:0}.fixture .grid-static-col{box-sizing:border-box}' +
	'.fixture .form-in-grid[hidden],.fixture .data-row[hidden]{display:none!important}' +
	'.fixture .grid-col-resize-handle{position:absolute;inset-inline-end:0;width:7px;height:12px}</style></head>' +
	'<body><main class="fixture">' + grid(field, cols, "target") + grid("other", stock, "control") + '</main></body></html>');
	await page.evaluate(({type, field}) => {
		const wrappers = ["target", "control"].map(id => document.getElementById(id));
		const grids = wrappers.map(wrapper => ({wrapper:[wrapper], form_grid:[wrapper.querySelector(".form-grid")],
			visible_columns:[], is_editable:()=>false}));
		window.cur_frm = {doctype:type, fields_dict:{[field]:{grid:grids[0]}, other:{grid:grids[1]}}};
		window.frappe = {};
		window.__ = x => x;
		window.$ = x => { if(typeof x === "function") { x(); return; }
			return { off(){return this;}, on(){return this;} }; };
		window.activations = 0;
		window.nativeResizeWidth = null;
		for (const wrapper of wrappers) {
			const row = wrapper.querySelector(".grid-row[data-name]");
			const bar = row.querySelector(".data-row"), editor = row.querySelector(".form-in-grid");
			const actionParent = row.querySelector(".btn-open-row").parentElement;
			const toggle = () => {
				window.activations++;
				document.activeElement.blur();
				bar.hidden = !bar.hidden;
				editor.hidden = !bar.hidden;
				row.classList.toggle("grid-row-open", bar.hidden);
			};
			actionParent.addEventListener("click", toggle);
			// Present in newer Frappe v16; the theme must never invoke both.
			actionParent.addEventListener("keydown", ev => {if(ev.key === "Enter") toggle();});
			editor.querySelector("button").addEventListener("click", toggle);
			wrapper.addEventListener("mousedown", ev => {
				const handle = ev.target.closest(".grid-col-resize-handle");
				if (handle) window.nativeResizeWidth = handle.closest("[data-fieldname]").getBoundingClientRect().width;
			});
		}
	}, {type, field});
	await page.addScriptTag({path:runtime});
	return page;
}

const gridState = page => page.evaluate(() => {
	const grid = document.querySelector("#target .form-grid");
	const bound = grid.getBoundingClientRect();
	function state(wrap, selector) {
		return [...wrap.querySelectorAll(selector)].map(cell => {
			const r=cell.getBoundingClientRect();
			return { id:cell.dataset.fieldname, width:Math.round(r.width), shown:r.left >= bound.left - 1 && r.right <= bound.right + 1 };
		});
	}
	return { head:state(grid,".grid-heading-row [data-fieldname]"), row:state(grid,".grid-body .data-row [data-fieldname]"),
		control:state(document.getElementById("control"),".grid-heading-row [data-fieldname]"),
		scroll:grid.scrollWidth > grid.clientWidth, overflow:document.documentElement.scrollWidth > innerWidth };
});

async function desktop(browser, type, dir) {
	const page = await fixture(browser, 706, dir, type);
	try {
		const native = type === "BOM" ? bom : stock;
		const lastUseful = type === "BOM" ? "qty_consumed_per_unit" : "uom";
		const fullWidths = () => page.getByRole("button",{name:"Show full widths",exact:true});
		const fit = () => page.getByRole("button",{name:"Fit columns",exact:true});
		const state = await gridState(page);
		assert.ok(state.head.find(c=>c.id===lastUseful)?.shown, JSON.stringify(state));
		assert.deepEqual(state.head.map(c=>c.id), native.map(c=>c[0]), "native order preserved");
		assert.deepEqual(state.head.map(c=>c.width), state.row.map(c=>c.width), "header and data stay aligned");
		assert.deepEqual(state.control.map(c=>c.width), stock.map(c=>c[2]), "another grid is unchanged");
		assert.ok(state.scroll && !state.overflow, "remaining columns scroll inside the grid");
		await fullWidths().click();
		assert.deepEqual((await gridState(page)).head.map(c=>c.width), native.map(c=>c[2]));
		await fit().click();
		assert.deepEqual((await gridState(page)).head.map(c=>c.width), state.head.map(c=>c.width));
		await page.locator('#target .grid-heading-row [data-fieldname="item_code"] .grid-col-resize-handle')
			.dispatchEvent("mousedown", {button:0});
		assert.equal(await page.evaluate(()=>nativeResizeWidth), native.find(c=>c[0]==="item_code")[2]);

		await page.evaluate(()=>{
			const field = Object.keys(cur_frm.fields_dict)[0];
			cur_frm.fields_dict[field].grid.visible_columns = [[{fieldname:"item_code", sticky:1}]];
			saas_theme.grid_row_selection.refresh();
		});
		assert.equal(await page.locator("#target [data-st-column-profile]").count(),0,"pinned width offsets beat compact display");
		assert.deepEqual((await gridState(page)).head.map(c=>c.width), native.map(c=>c[2]));
	} finally {
		await page.close();
	}
}

async function keyboard(browser) {
	const page = await fixture(browser, 706, "ltr", "Stock Entry");
	try {
		const rowAction = page.locator("#target").getByRole("button",{name:"Open row details",exact:true});
		await rowAction.focus();
		await page.keyboard.press("Enter");
		await page.waitForFunction(()=>document.activeElement?.classList.contains("grid-collapse-row"));
		assert.equal(await page.evaluate(()=>activations),1,"only one native toggle");
		assert.equal(await page.locator("#target .form-in-grid input").inputValue(),"Do not change");
		await page.keyboard.press("Enter");
		await page.waitForFunction(()=>document.activeElement?.hasAttribute("data-st-row-action"));
		await page.keyboard.press("Space");
		await page.waitForFunction(()=>document.activeElement?.classList.contains("grid-collapse-row"));
		assert.equal(await page.evaluate(()=>activations),3,"Space also opened once");
		await page.keyboard.press("Enter");
		await page.waitForFunction(()=>document.activeElement?.hasAttribute("data-st-row-action"));
		assert.equal(await page.evaluate(()=>activations),4);
		await rowAction.evaluate(e=>e.setAttribute("aria-disabled","true"));
		await rowAction.press("Enter");
		assert.equal(await page.evaluate(()=>activations),4,"disabled action stays disabled");
	} finally {
		await page.close();
	}
}

(async () => {
	const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || "/usr/bin/google-chrome"});
	try {
		for (const dir of ["ltr","rtl"]) {
			for (const type of ["Stock Entry","BOM"]) {
				await desktop(browser,type,dir);
				console.log("Compact and full-width layout passed",type,dir);
			}
			const phone = await fixture(browser, 355, dir, "Stock Entry");
			try {
				await phone.locator("#target .form-grid").evaluate(g=>g.style.minWidth="738px");
				const s = await gridState(phone);
				assert.ok(s.scroll && !s.overflow,"phone scroll stays within its grid after row close");
			} finally {
				await phone.close();
			}
		}
		const wide = await fixture(browser, 960,"ltr","BOM");
		try {
			assert.equal(await wide.locator("#target .st-grid-density-toggle").isVisible(),false);
			assert.deepEqual((await gridState(wide)).head.map(c=>c.width),bom.map(c=>c[2]));
		} finally {
			await wide.close();
		}
		await keyboard(browser);
		console.log("Stock/BOM compact columns, native resizing/pins, and keyboard row open/close passed.");
	} finally {
		await browser.close();
	}
})().catch(error=>{console.error(error);process.exitCode=1;});
