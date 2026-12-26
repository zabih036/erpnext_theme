#!/usr/bin/env node
"use strict";
/*
 * Real Home controller functions under a mocked Frappe v16 boot.
 * A Module Def called Geo produces a computed boot sidebar WITHOUT
 * any Sidebar record. Customize may only offer server-listed records.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = fs.readFileSync(path.join(__dirname,
	"../saas_theme/public/home/overview.js"), "utf8");
new vm.Script(src);
const start=src.indexOf("\tfunction get_sidebar_candidates() {");
const end=src.indexOf("\n\tfunction quick_card(",start);
assert.ok(start>=0 && end>start,"Home catalog controller functions must exist");
const code=src.slice(start,end);

const calls=[];
const document={};
let moduleSidebars={
	Buying:{name:"Buying",label:"Buying",items:[{type:"Link"}],header_icon:"cart"},
	Geo:{name:"Geo",label:"Geo",items:[{type:"Link"}],computed:1},
	Manufacturing:{name:"Manufacturing",items:[{type:"Link"}]},
};
const html={value:""};
let hidden=false;
const wrapper={
	length:1,
	closest(selector){assert.equal(selector,"body");return {length:1};},
	find(selector) {
		if(selector===".st-hub-quick-grid")
			return {first(){return {attr(){},removeAttr(){return this;},empty(){html.value="";return this;},html(v){html.value=v;return this;}};}};
		if(selector===".st-hub-quick-section")
			return {attr(){return this;},removeAttr(){return this;},hide(){hidden=true;return this;},show(){hidden=false;return this;}};
		throw Error("Unexpected selector "+selector);
	}
};
const jq=(arg)=>{
	if(arg===document)return {trigger(name){calls.push(name);}};
	throw Error("Unexpected jQuery argument");
};
let allowed_sidebar_names=null,sidebar_access_request=0;
const frappe={
	boot:{module_sidebars:moduleSidebars,workspace_sidebar_item:{
		Legacy:{name:"Legacy",items:[{type:"Link"}]}
	}},
	app:{sidebar:{module_landing_route:name=>"/desk/"+name.toLowerCase()}},
	call:async ({method,args})=>{
		if (method==="saas_theme.home.get_home_sidebar_catalog") {
			assert.equal(args,undefined,"Never trust boot module names as catalog input");
			// Even if a stale Python worker claims Geo is allowed, the
			// direct permission-aware Sidebar List must exclude it.
			return {message:{allowed:["Buying","Geo","Manufacturing"]}};
		}
		assert.equal(method,"frappe.client.get_list");
		assert.equal(args.doctype,"Sidebar");
		assert.deepEqual(Array.from(args.fields),["name"]);
		assert.deepEqual(Array.from(args.filters[0].slice(0,2)),["name","in"]);
		assert.ok(args.filters[0][2].includes("Geo"));
		return {message:[{name:"Buying"},{name:"Manufacturing"}]};
	}
};
const ctx={allowed_sidebar_names,sidebar_access_request,document,$:jq,
	frappe,window:{location:{pathname:"/desk/home"}},__:(s)=>s,
	slug:s=>s.toLowerCase(),quick_card:s=>s.name,escape_html:s=>s,
	arrow_icon:()=>"",};
vm.createContext(ctx);
vm.runInContext(code,ctx);
assert.deepEqual(Array.from(vm.runInContext("get_quick_access()",ctx)),[]);
async function check(){
	await vm.runInContext("load_allowed_sidebars",ctx)(wrapper);
	assert.deepEqual(Array.from(vm.runInContext(
		"get_quick_access().map(item => item.name)",ctx)),["Buying","Manufacturing"],
		"Geo excluded even when stale theme backend approves it; legacy entries excluded");
	assert.equal(html.value,"BuyingManufacturing");
	assert.equal(hidden,false);
	assert.ok(calls.includes("saas_home_sidebars_ready"));
	// Boot could be empty on a new user even when old workspace sidebar
	// cache still has entries. Never revive the retired source.
	frappe.boot.module_sidebars={};
	await vm.runInContext("load_allowed_sidebars",ctx)(wrapper);
	assert.equal(html.value,"");
	assert.equal(hidden,true);
	ctx.allowed_sidebar_names=null;
	assert.deepEqual(Array.from(vm.runInContext(
		"get_sidebar_candidates().map(x=>x.name)",ctx)),[]);
	console.log("Home uses authoritative Sidebar List catalog; computed Geo and stale legacy boot entries excluded.");
}
check().catch(e=>{console.error(e);process.exitCode=1;});
