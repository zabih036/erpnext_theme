#!/usr/bin/env node
"use strict";
/*
 * Frappe v16 Page view regression: style only a registered script/Page
 * route (HR Dashboard), never Form/List/Report/Workspaces/native widgets.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const script=fs.readFileSync(path.join(__dirname,
	"../saas_theme/public/js/custom_page_scope.js"),"utf8");
const css=fs.readFileSync(path.join(__dirname,
	"../saas_theme/public/css/custom_page_design.css"),"utf8");
new vm.Script(script);

class FakeClassList {
	constructor(){this.values=new Set();}
	add(s){this.values.add(s);}
	remove(s){this.values.delete(s);}
	contains(s){return this.values.has(s);}
}
const hr={
	name:"human-resource-dashboard",
	classList:new FakeClassList(),
	getAttribute(n){return n==="data-page-route"?this.name:null;},
	querySelector(selector){
		if(selector===".layout-main-section")return {};
		if(selector===".form-page, .list-view, .report-wrapper")return null;
		return null;
	}
};
const form={...hr,name:"Form/Purchase Invoice",classList:new FakeClassList()};
const workspace={...hr,name:"Workspaces",classList:new FakeClassList()};
let page=hr,route=["human-resource-dashboard"];
const document={
	readyState:"loading",
	onDOMContentLoaded:null,
	addEventListener(name,fn){if(name==="DOMContentLoaded")this.onDOMContentLoaded=fn;},
	querySelectorAll(selector){
		assert.equal(selector,".page-container.st-themed-custom-page");
		return [hr,form,workspace].filter(p=>p.classList.contains("st-themed-custom-page"));
	}
};
const events={};
const jq=(arg)=>{
	assert.equal(arg,document);
	return {
		on(name,fn){events[name]=fn;return this;},
		ready(fn){events.ready=fn;return this;}
	};
};
const frappe={
	get_route:()=>route,
	container:{get page(){return page;}},
	standard_pages:{},
};
const win={
	$:jq,frappe,locals:{Page:{"human-resource-dashboard":{name:"human-resource-dashboard"}}},
	saas_theme:{},
};
const env={window:win,document,frappe,$:jq,requestAnimationFrame(fn){fn();},console};
vm.runInNewContext(script,env);
const sync=win.saas_theme.custom_page_scope.sync;
assert.equal(typeof sync,"function");
sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),true,
	"HR Dashboard must get scoped professional Page design");
route=["Form","Purchase Invoice","ACC-PINV-00001"];page=form;sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),false,
	"Leaving a custom Page removes the active style marker");
assert.equal(form.classList.contains("st-themed-custom-page"),false,
	"Purchase Invoice Form must never receive custom Page styles");
route=["Workspaces"];page=workspace;sync();
assert.equal(workspace.classList.contains("st-themed-custom-page"),false,
	"Native Workspaces must remain untouched");
route=["human-resource-dashboard"];page=hr;hr.name="wrong-route";sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),false,
	"Never apply a Page style if the active wrapper is not the route's Page");
hr.name="human-resource-dashboard";sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),true);
assert.ok(events["page-change.st_custom_page_scope"],"Page navigation event bound");

for(const required of [
	".page-container.st-themed-custom-page",
	".page-head .page-title .title-text",
	".layout-main-section > .page-form",
	".layout-main-section h1",
	".metric-card", ".kpi-card", ".stat-card",
	"table:not(.dt-table)",".btn:focus-visible",
	"@media (max-width: 600px)",
	"@media (prefers-reduced-motion: reduce)",
	'[data-theme="dark"]',
]) assert.ok(css.includes(required),"Custom Page design missing "+required);
assert.ok(!css.includes(".form-page .form-control"),
	"Never style transactional Form inputs through this Page stylesheet");
assert.ok(!css.includes(".list-view .datatable"),
	"Never override native List/Report cells");
console.log("Custom HR Page scope, Form/Workspace isolation, typography, cards, tables, mobile and dark styles passed.");
