#!/usr/bin/env node
"use strict";

// Frappe v16 structures and inline widths with the actual production theme
// cascade. All data is synthetic. No Desk session or network is needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright");
const css = require("./browser_assets");
const read = file => fs.readFileSync(path.join(__dirname, "../saas_theme/public", file), "utf8");

function gridRow(width, heading) {
	const cols = [width - 441, 154, 174].map((size, i) =>
		`<div class="col grid-static-col" data-fieldname="${["account","debit","credit"][i]}"
			style="width:${size}px;flex:1 0 ${size}px"><div class="static-area ellipsis">
			${heading ? ["Account","Debit","Credit"][i] : ["Account A","0","1,000.00"][i]}</div></div>`);
	return `<div class="grid-row"><div class="data-row row">
		<div class="row-check col"></div><div class="row-index col">1</div>${cols.join("")}
		<div class="col ${heading?"grid-static-col pointer":""}">${heading?"Gear":'<button class="btn-open-row">Edit</button>'}</div>
	</div></div>`;
}
function listRow(head) {
	const cells = ["subject","type","supplier","date","name"].map((field,i) =>
		`<div data-fieldname="${field}" class="list-row-col ellipsis" ${i===1?'style="width:126px;flex:0 0 126px"':""}>
			<span class="ellipsis" ${head?'data-sort-by="'+field+'"':""}>
			${head ? ["Subject","Type","Supplier Name","Posting Date","ID"][i] : (i===4?"MAT-STE-2026-100023":"Example")}
			</span></div>`).join("");
	return `<div class="list-row-container"><div class="level ${head?"list-row-head":"list-row"}">
		<div class="level-left ellipsis">${cells}</div><div class="level-right">2 mins · 1 · ☆</div></div></div>`;
}

async function check(page, dir) {
	const widths = [[704,791],[704,1134],[704,1081],[704,1001],[732,801],[704,761],[704,741],[981,791],[320,791]];
	const grids = widths.map(([w,total]) => `<div class="frappe-control" data-fieldtype="Table" style="width:${w}px">
		<div class="form-grid-container"><div class="form-grid"><div class="grid-heading-row">${gridRow(total,true)}</div>
		<div class="grid-body"><div class="rows">${gridRow(total,false)}</div></div></div></div></div>`).join("");
	const tabs = Array.from({length:9},(_,i)=>`<li class="nav-item"><a class="nav-link" href="#tab${i}">Project tab ${i}</a></li>`).join("");
	const kpi = '<div class="widget number-widget-box"><div class="widget-head"><span class="widget-title">Open orders</span></div><div class="widget-body"><div class="number">0</div></div></div>';
	const chart = label => `<div class="widget dashboard-widget-box"><div class="widget-head">
		<div class="widget-label">Payments</div><div class="widget-control"><button>${label}</button></div></div>
		<div class="widget-body"><div class="chart-empty-state"><div class="chart-empty-sample">Axis</div></div></div></div>`;
	await page.setContent(`<!doctype html><html dir="${dir}" data-theme="${dir==="rtl"?"dark":"light"}">
		<style>
		*{box-sizing:border-box}body{margin:0;font:14px Arial}
		.data-row.row{display:flex;flex-wrap:nowrap;width:max-content;min-width:100%}
		.form-grid .grid-row>.row .col:last-child{max-width:30px;min-width:30px;position:sticky;right:0}
		.level,.level-left,.level-right{display:flex;align-items:center}
		.level-left{flex:4;min-width:80%}.level-right{position:sticky;right:0}
		.list-row-col{flex:1;min-width:50px;margin-inline-end:15px}
		.ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
		.result{display:table;min-width:100%}.list-row-container{width:fit-content;min-width:100%}
		.widget-group-body{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
		.grid-col-2{grid-template-columns:repeat(2,minmax(0,1fr))}
		</style><body>
		<div class="form-layout"><div class="form-page" style="width:704px">
		<div class="form-tabs-list"><ul class="form-tabs nav">${tabs}</ul></div>${grids}</div></div>
		<div class="layout-main-section-wrapper list-view" style="width:704px"><div class="frappe-list">
		<div class="result-container"><div class="result" style="--list-right-width:154px">${listRow(true)+listRow(false)}</div></div></div></div>
		<div id="page-dashboard-view"><div class="dashboard"><div class="widget-group">
		<div class="widget-group-body grid-col-3">${kpi.repeat(4)}</div></div>
		<div class="widget-group-body grid-col-2">${chart("Last month")+chart("This financial year")}</div></div></div>
		<div class="st-dashboard-v9 st-dashboard-v10"><div id="trend"></div></div>
		</body></html>`);
	await page.addStyleTag({content:css});
	await page.evaluate(()=>{window.__=s=>s;window.frappe={get_route:()=>["dashboard-view"]};});
	await page.addScriptTag({content:read("forms/tabs.js")});
	await page.addScriptTag({content:read("dashboard/cards.js")});
	const result = await page.evaluate(({dir,widths})=>{
		const issues = [];
		const rect = node => node.getBoundingClientRect();
		const inside = (a,b) => a.left>=b.left-1 && a.right<=b.right+1;
		const clear = (a,b) => Math.min(a.right,b.right)-Math.max(a.left,b.left)<1;
		const end = node => {node.scrollLeft = (dir==="rtl"?-1:1)*node.scrollWidth;};
		document.querySelectorAll(".form-grid").forEach((grid,i)=>{
			const [w,total]=widths[i];
			if (grid.clientWidth>w || getComputedStyle(grid).overflowX!=="auto") issues.push(["viewport",w,total]);
			end(grid);
			const [label,value]=[...grid.querySelectorAll('[data-fieldname="credit"]')].map(rect);
			if (!inside(value,rect(grid)) || Math.abs(label.left-value.left)>1 ||
				!clear(value,rect(grid.querySelector(".btn-open-row"))) || !clear(label,rect(grid.querySelector(".pointer"))))
				issues.push(["grid",w,total,grid.scrollLeft,label.left,value.left]);
		});
		const strip=document.querySelector(".form-tabs-list");
		const last=strip.querySelector(".nav-item:last-child a");
		last.focus({preventScroll:true});
		if (!inside(rect(last),rect(strip)) || strip.scrollWidth<=strip.clientWidth ||
			getComputedStyle(strip).overflowX!=="auto") issues.push("tab focus or overflow");
		const list=document.querySelector(".result-container");
		end(list);
		const ids = [...list.querySelectorAll('[data-fieldname="name"]')];
		for (const id of ids) {
			const side=id.parentNode.nextElementSibling;
			if (!clear(rect(id),rect(side)) || !inside(rect(id),rect(list)) || !inside(rect(side),rect(list))
				|| id.firstElementChild.scrollWidth>id.clientWidth+1) issues.push(["list",rect(id).x,rect(side).x,rect(list).x,list.scrollWidth]);
		}
		if (Math.abs(rect(ids[0]).x-rect(ids[1]).x)>2) issues.push("list alignment");
		const cards=document.querySelector(".grid-col-3");
		for (const [w,columns] of [[1052,4],[704,2],[390,1]]) {
			cards.parentNode.style.width=w+"px";
			const count=new Set([...cards.children].map(el=>rect(el).left)).size;
			if (count!==columns) issues.push(["cards",w,count]);
		}
		const [a,b]=[...document.querySelectorAll(".grid-col-2 .widget-body")].map(rect);
		if (Math.abs(a.top-b.top)>1 || document.querySelector(".chart-empty-sample").offsetWidth ||
			!document.querySelector(".st-chart-status") || document.querySelector(".st-dv-kpi-wave")) issues.push("chart states");
		return issues;
	},{dir,widths});
	assert.deepEqual(result,[],dir+" "+JSON.stringify(result));

	await page.addScriptTag({content:read("forms/journal_entry.js")});
	const states=await page.evaluate(()=>{
		const column=document.querySelector('.grid-body [data-fieldname="debit"]');
		const amount=column.querySelector(".static-area");
		const doc={debit_in_account_currency:0};
		const row={doc,columns:{debit_in_account_currency:[column]}};
		const grid={grid_rows:[row],visible_columns:[]};
		window.cur_frm={doctype:"Journal Entry",doc:{docstatus:0},fields_dict:{accounts:{grid}}};
		const read=()=>{window.saas_theme.journalEntry.refresh();return getComputedStyle(amount).visibility;};
		// A cached cur_frm is not authoritative while Dashboard View is active.
		const result=[read()];
		window.frappe.get_route=()=>["Form","Journal Entry","new-journal-entry-1"];
		result.push(read());
		doc.account_currency="AFN";
		result.push(read());
		doc.account_currency="";
		doc.debit_in_account_currency=25;
		result.push(read());
		doc.debit_in_account_currency=0;
		window.cur_frm.doc.docstatus=1;
		result.push(read());
		return result;
	});
	assert.deepEqual(states,["visible","hidden","visible","visible","visible"]);

	const source=read("home/analytics.js");
	await page.addScriptTag({content:source.slice(source.indexOf("\tfunction line_points("),source.indexOf("\n\tfunction production_chart("))});
	const clipped=await page.evaluate(()=>{
		window.esc=String;
		window.money=n=>"AFN "+n.toFixed(2);
		const result=[];
		const panel=document.querySelector("#trend");
		for (const width of [260,320,535,850]) {
			panel.style.width=width+"px";
			panel.innerHTML=trend_chart({labels:["Jul","Aug","Sep","Oct","Nov","Dec"],revenue:[-1256310,4300,0,1,4,649000]},width);
			const svg=panel.querySelector("svg").getBoundingClientRect();
			for (const tick of panel.querySelectorAll("text")) {
				const r=tick.getBoundingClientRect();
				if (r.left<svg.left-1 || r.right>svg.right+1 || r.height<10) result.push([width,tick.textContent,r.left,r.right]);
			}
		}
		return result;
	});
	assert.deepEqual(clipped,[]);
}

async function loginFallback(browser) {
	const page=await browser.newPage();
	try {
		// Simulate the first request failing before web_include_js runs.
		const logo="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='10'/%3E";
		await page.setContent(`<span class="st-login-logo-frame"><img class="app-logo st-login-company-logo"
			src="data:image/png,broken" data-fallback-src="${logo}"><span class="st-login-monogram">T</span></span>
			<span data-st-company-name>Test</span>`);
		await page.addStyleTag({content:read("login/branding.css")});
		await page.evaluate(()=>{window.frappe={call:async()=>({message:{company:"Test",company_logo:"data:image/png,broken"}})};});
		await page.addScriptTag({content:read("login/authentication.js")});
		await page.waitForSelector(".st-login-logo-frame.has-logo",{timeout:3000});
		await page.evaluate(()=>document.dispatchEvent(new Event("login_rendered")));
		await page.waitForTimeout(180);
		assert.equal(await page.locator(".app-logo").getAttribute("src"),logo);
		assert.equal(await page.locator(".st-login-monogram").isVisible(),false);
	} finally {await page.close();}
}

(async()=>{
	const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
	try {
		await loginFallback(browser);
		for (const dir of ["ltr","rtl"]) {
			const page=await browser.newPage({viewport:{width:1363,height:936}});
			const errors=[];
			page.on("pageerror",e=>errors.push(e.message));
			await check(page,dir);
			assert.deepEqual(errors,[]);
			await page.close();
		}
		console.log("Desk grids, list IDs, Project tabs, chart states, KPI wrapping and currency ticks passed.");
	} finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
