#!/usr/bin/env node
"use strict";
/*
 * Actual custom_page_scope.js controller tested with a lightweight DOM.
 * The HR dashboard's native markup need not use ".metric-card":
 * individual labels and numbers become visual KPI cards in place.
 * Regular Forms, Reports and Workspaces remain untouched.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname,
	"../saas_theme/public/js/custom_page_scope.js"),"utf8");
const css = fs.readFileSync(path.join(__dirname,
	"../saas_theme/public/css/custom_page_design.css"),"utf8");
new vm.Script(script);

class Classes {
	constructor(){this.values=new Set();}
	add(name){this.values.add(name);}
	remove(name){this.values.delete(name);}
	contains(name){return this.values.has(name);}
}
function elem(text=""){
	return {textContent:text,children:[],classList:new Classes(),parentElement:null,
		attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;}};
}

const header=elem("Human Resource (HR) Dashboard");
const section=elem("Today's Attendance");
const label=elem("Present");
const card=elem("Present\n0\nNo submitted status");
label.parentElement=card;card.children=[label];
const actionBar=elem();
const buttons=["Employees","Mark Attendance","Leaves","Generate Salaries"].map(label=>{
	const button=elem(label);button.parentElement=actionBar;return button;
});
actionBar.contains=button=>buttons.includes(button);
const main=elem();
const sectionSurface=elem("Today's Attendance\\nPresent 0");
sectionSurface.parentElement=main;
section.parentElement=sectionSurface;
card.parentElement=sectionSurface;
sectionSurface.querySelectorAll=selector=>{
	if(selector===".stcp-section-heading")return [section];
	throw Error("Unexpected section selector "+selector);
};
sectionSurface.querySelector=selector=>{
	if(selector.includes(".stcp-metric-card"))return card;
	return null;
};
const hero=elem("Human Resource (HR) Dashboard");
hero.parentElement=main;header.parentElement=hero;actionBar.parentElement=hero;
hero.querySelectorAll=selector=>{
	if(selector===".stcp-section-heading")return [];
	throw Error("Unexpected hero selector "+selector);
};
hero.querySelector=selector=>selector===".stcp-actions"?actionBar:null;
// The HR app may paint a single tinted root behind multiple independent
// metric sections. Only this root should become canvas-transparent,
// never the native Page or each card's parent.
const dashboardRoot=elem();
dashboardRoot.parentElement=main;
hero.parentElement=dashboardRoot;
sectionSurface.parentElement=dashboardRoot;
dashboardRoot.querySelectorAll=selector=>{
	if(selector===".stcp-section-heading")return [section,elem("Monthly Salary Processing")];
	throw Error("Unexpected dashboard root selector "+selector);
};
dashboardRoot.querySelector=selector=>selector===".stcp-metric-card"?card:null;
const headingNodes=[header,section];
const metricNodes=[label];
main.querySelectorAll=selector=>{
	if(selector==="h1, h2, h3, h4")return headingNodes;
	if(selector==="span, small, strong, p, div, label")return metricNodes;
	if(selector==="button, a.btn")return buttons;
	if(selector===".stcp-section-heading")return [section];
	throw Error("Unexpected custom Page selector "+selector);
};
main.querySelector=selector=>selector===".stcp-dashboard-title"?header:null;

function page(name,body) {
	const p=elem();
	p.name=name;
	p.querySelector=selector=>{
		if(selector===".layout-main-section")return body || null;
		if(selector===".form-page, .list-view, .report-wrapper" ||
			selector===".island-page-body")return null;
		throw Error("Unexpected Page selector "+selector);
	};
	p.getAttribute=key=>key==="data-page-route"?p.name:null;
	return p;
}
const hr=page("human-resource-dashboard",main);
const form=page("Form/Purchase Invoice",main);
const workspace=page("Workspaces",main);
let currentPage=hr;
let route=["human-resource-dashboard"];
const documents=[hr,form,workspace];
const document={
	readyState:"loading",
	addEventListener(){},
	querySelectorAll(sel){
		assert.equal(sel,".page-container.st-themed-custom-page");
		return documents.filter(p=>p.classList.contains("st-themed-custom-page"));
	}
};
const events={};
const jq=target=>{
	assert.equal(target,document);
	return {on(name,fn){events[name]=fn;return this;},ready(fn){events.ready=fn;return this;}};
};
let observer=null;
class Observer {
	constructor(cb){this.callback=cb;observer=this;}
	observe(main,opts){this.target=main;this.opts=opts;}
	disconnect(){this.target=null;}
}
const frappe={
	get_route:()=>route,
	container:{get page(){return currentPage;}},
	standard_pages:{},
	pages:{"human-resource-dashboard":hr},
};
const win={
	$:jq,frappe,MutationObserver:Observer,
	locals:{Page:{"human-resource-dashboard":{name:"human-resource-dashboard"}}},
	saas_theme:{},
};
const env={window:win,document,frappe,$:jq,MutationObserver:Observer,requestAnimationFrame(fn){fn();},console};
vm.runInNewContext(script,env);
const sync=win.saas_theme.custom_page_scope.sync;
assert.equal(typeof sync,"function");
sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),true);
assert.equal(header.classList.contains("stcp-dashboard-title"),true);
assert.equal(section.classList.contains("stcp-section-heading"),true);
assert.equal(card.classList.contains("stcp-metric-card"),true,
	"Unstyled HR Present / 0 tile must acquire semantic KPI presentation");
assert.equal(card.attrs["data-stcp-tone"],"success");
assert.equal(actionBar.classList.contains("stcp-actions"),true,
	"Existing HR navigation actions must be styled as one responsive group");
assert.equal(sectionSurface.classList.contains("stcp-section-surface"),true,
	"Actual section wrapper must receive a single elevated surface");
assert.equal(hero.classList.contains("stcp-hero-surface"),true,
	"Existing heading/actions wrapper must become a unified dashboard hero");
assert.equal(dashboardRoot.classList.contains("stcp-dashboard-content"),true,
	"Existing custom HR root background must not hide the single Page canvas");
assert.equal(main.classList.contains("stcp-section-surface"),false,
	"Never apply a section card to the whole custom Page");
assert.equal(observer.target,main);
assert.equal(observer.opts.subtree,true);
assert.equal(observer.opts.childList,true);
assert.equal(observer.opts.attributes,undefined,
	"Observer must not loop on theme class updates");

// An asynchronously rendered metric (after the page first opens) is
// decorated when the original custom Page's DOM receives new children.
const laterLabel=elem("Absent"),laterCard=elem("Absent 0");
laterLabel.parentElement=laterCard;laterCard.parentElement=main;
metricNodes.push(laterLabel);
observer.callback([{type:"childList",addedNodes:[laterCard],removedNodes:[]}]);
assert.equal(laterCard.classList.contains("stcp-metric-card"),true);
assert.equal(laterCard.attrs["data-stcp-tone"],"warning");

route=["Form","Purchase Invoice","ACC-PINV-00001"];currentPage=form;sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),false);
assert.equal(form.classList.contains("st-themed-custom-page"),false);
assert.equal(observer.target,null,"Observer must detach on Form route");

route=["Workspaces"];currentPage=workspace;sync();
assert.equal(workspace.classList.contains("st-themed-custom-page"),false);

route=["human-resource-dashboard"];currentPage=hr;hr.name="wrong-route";sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),false);
hr.name="human-resource-dashboard";
sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),true);

// Some Frappe pages register in frappe.pages before locals.Page is ready.
delete win.locals.Page["human-resource-dashboard"];
sync();
assert.equal(hr.classList.contains("st-themed-custom-page"),true,
	"Frappe Page wrapper registration must suffice before locals Page arrives");
assert.ok(events["page-change.st_custom_page_scope"]);

for(const required of [
	".page-container.st-themed-custom-page",
	".page-head .page-title .title-text",
	".layout-main-section > .page-form",
	".stcp-dashboard-title", ".stcp-section-heading",
	".stcp-metric-card", ".stcp-actions",
	".stcp-section-surface", ".stcp-hero-surface", ".stcp-dashboard-content",
	'[data-stcp-tone="success"]', '[data-stcp-tone="warning"]',
	"table:not(.dt-table)",".btn:focus-visible",
	"@media (max-width: 600px)",
	"@media (prefers-reduced-motion: reduce)",
	'[data-theme="dark"]',
]) assert.ok(css.includes(required),"Professional custom Page styling missing "+required);
assert.ok(!css.includes(".form-page .form-control"));
assert.ok(!css.includes(".list-view .datatable"));
console.log("Custom HR dashboard cards/actions/async rendering and native Frappe Page isolation passed.");
